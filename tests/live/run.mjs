import { drill } from "./restore.mjs";
import { rmSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";
import { spawn } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { createClient } from "@supabase/supabase-js";
import { createServer } from "vite";
import { SMTPServer } from "smtp-server";
import { simpleParser } from "mailparser";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";
import chrome from "@sparticuz/chromium";
import { TOTP } from "otpauth";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:5173",
  secret = () => randomBytes(32).toString("hex");
const password = secret(),
  key = secret(),
  sign = (role) => jwt.sign({ role }, key, { expiresIn: "20m" });
const anon = sign("anon"),
  service = sign("service_role");
const rootDir = mkdtempSync(tmpdir() + "/nova-drill-");
const options = {
  user: "postgres",
  port: 55432,
  password,
  databaseDir: rootDir + "/source",
  persistent: true,
  autoRehydrateSymlinks: true,
  postgresFlags: ["-c", "unix_socket_directories="],
  onLog: () => {},
  onError: () => {},
};
const pg = new EmbeddedPostgres(options);
const kids = [];
let db,
  vite,
  browser,
  mail,
  inbox = [];
function start(bin, args, env) {
  const p = spawn(bin, args, {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  kids.push(p);
  for (const stream of [p.stdout, p.stderr])
    stream.on("data", (data) => {
      const err = String(data);
      if (/fatal|panic|error starting/i.test(err))
        console.error(bin, "service startup error");
    });
  p.on("exit", (c) => {
    if (c) console.error(bin, "exit", c);
  });
}
async function wait(url) {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await sleep(150);
  }
  throw Error("Startup failed at " + url);
}
const conn = (user) =>
  "postgres://" +
  user +
  ":" +
  password +
  "@127.0.0.1:55432/postgres?sslmode=disable";
const api = (token = anon) =>
  createClient(base, token, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
const unwrap = ({ data, error }) => {
  if (error) throw Error(error.code + " " + error.message);
  return data;
};
try {
  await pg.initialise();
  await pg.start();
  console.log("DB ready");
  db = pg.getPgClient("postgres", "127.0.0.1");
  await db.connect();
  await db.query(`create role supabase_auth_admin login password '${password}';
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path=auth,public;
create role anon;create role authenticated;create role service_role bypassrls;
create role authenticator login noinherit password '${password}';
grant anon,authenticated,service_role to authenticator;
create extension if not exists pgcrypto;`);
  mail = new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    authOptional: true,
    onData(stream, _, done) {
      simpleParser(stream).then((m) => {
        inbox.push(m);
        done();
      }, done);
    },
  });
  mail.listen(55250, "127.0.0.1");
  start("bash", ["tests/live/auth.sh"], {
    DATABASE_URL: conn("supabase_auth_admin"),
    JWT_SECRET: key,
  });
  await wait("http://127.0.0.1:59998/health");
  console.log("PostgreSQL and Supabase Auth ready");
  await db.query(
    "grant usage on schema auth to anon, authenticated,service_role",
  );
  await db.query(
    readFileSync("backend/supabase/migrations/20261226000100_foundation.sql", "utf8"),
  );
  await db.query(
    readFileSync("backend/supabase/migrations/20261226000200_import.sql", "utf8"),
  );
  await db.query(
    readFileSync("backend/supabase/migrations/20261226000300_followup.sql", "utf8"),
  );
  await db.query(
    readFileSync("backend/supabase/migrations/20261226000400_management.sql", "utf8"),
  );
  await db.query("grant select on public.profiles to service_role");
  start("tests/live/.bin/postgrest", [], {
    PGRST_DB_URI: conn("authenticator"),
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: key,
    PGRST_SERVER_HOST: "127.0.0.1",
    PGRST_SERVER_PORT: "55433",
    PGRST_DB_POOL: "5",
  });
  await wait("http://127.0.0.1:55433/");
  const route = (target, prefix) => ({
    target,
    changeOrigin: true,
    rewrite: (path) => path.slice(prefix.length),
  });
  vite = await createServer({
    root: "frontend",
    envFile: false,
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(base),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(anon),
    },
    server: {
      port: 5173,
      host: "127.0.0.1",
      strictPort: true,
      proxy: {
        "/auth/v1": route("http://127.0.0.1:59998", "/auth/v1"),
        "/rest/v1": route("http://127.0.0.1:55433", "/rest/v1"),
        "/functions/v1/invite": route(
          "http://127.0.0.1:59888",
          "/functions/v1",
        ),
      },
    },
  });
  await vite.listen();
  const root = api(service);
  const users = [];
  for (let i = 0; i < 6; i++) {
    const email = "invented" + i + "@example.com",
      password = secret();
    const { user } = unwrap(
      await root.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      }),
    );
    users.push({ email, password, id: user.id });
  }
  const seed = readFileSync("backend/tests/seed.sql", "utf8")
    .replace("insert into auth.users(id) values(ids[i]);", "")
    .replace(
      "for i in 11..16 loop",
      users
        .map((u, i) => "ids[" + (i + 11) + "] := '" + u.id + "';")
        .join("\n") + " for i in 11..16 loop",
    );
  await db.query(seed);
  console.log("Two fictional distributors provisioned");
  const login = async (i) => {
    const client = api();
    const { email, password } = users[i];
    unwrap(await client.auth.signInWithPassword({ email, password }));
    return client;
  };
  const staff = await login(0);
  const orgs = unwrap(await staff.from("organisations").select("id"));
  assert.equal(orgs.length, 1);
  console.log("PASS real password login and scoped PostgREST read");
  /* tests */
  const staffB = await login(1),
    owner = await login(2),
    admin = await login(4),
    inactive = await login(5);
  const orgA = orgs[0].id,
    orgB = unwrap(await staffB.from("organisations").select("id").single()).id;
  assert.notEqual(orgA, orgB);
  for (const [client, org, other] of [
    [staff, orgA, orgB],
    [staffB, orgB, orgA],
  ]) {
    for (const name of [
      "organisations",
      "profiles",
      "customers",
      "customer_aliases",
      "mobile_consents",
      "stopped_numbers",
      "imports",
      "invoices",
      "templates",
      "activities",
      "audit_log",
    ]) {
      const field = name === "organisations" ? "id" : "organisation_id";
      const rows = unwrap(await client.from(name).select(field));
      assert.equal(rows.length > 0, name !== "audit_log");
      assert(rows.every((row) => row[field] === org));
      assert.equal(
        unwrap(await client.from(name).select(field).eq(field, other)).length,
        0,
      );
    }
    assert.equal(
      (await client.rpc("switch_organisation", { p_org: other })).error?.code,
      "42501",
    );
  }
  assert.equal(unwrap(await inactive.from("customers").select("id")).length, 0);
  assert.equal(
    (
      await owner.rpc("set_staff_active", {
        p_id: users[1].id,
        p_active: false,
      })
    ).error?.code,
    "42501",
  );
  unwrap(
    await owner.rpc("set_staff_active", { p_id: users[0].id, p_active: false }),
  );
  assert.equal(unwrap(await staff.from("customers").select("id")).length, 0);
  unwrap(
    await owner.rpc("set_staff_active", { p_id: users[0].id, p_active: true }),
  );
  console.log(
    "PASS 11 tables in both directions, staff scope, owner controls, inactive and reactivated profiles",
  );
  assert.equal((await admin.rpc("list_organisations")).error?.code, "42501");
  const factor = unwrap(await admin.auth.mfa.enroll({ factorType: "totp" }));
  const otp = new TOTP({ secret: factor.totp.secret });
  const initialCode = otp.generate();
  unwrap(
    await admin.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: initialCode,
    }),
  );
  assert.equal(unwrap(await admin.rpc("list_organisations")).length, 2);
  for (const id of [orgA, orgB]) {
    unwrap(await admin.rpc("switch_organisation", { p_org: id }));
    assert.equal(
      unwrap(await admin.from("organisations").select("id").single()).id,
      id,
    );
  }
  console.log(
    "PASS actual Admin MFA enrollment, pre-verification denial, AAL2 and switching",
  );
  start(
    "tests/live/node_modules/.bin/deno",
    [
      "run",
      "--node-modules-dir=manual",
      "--allow-net=127.0.0.1",
      "--allow-env",
      "--allow-read",
      "tests/live/invite.ts",
    ],
    { ANON: anon, SERVICE: service },
  );
  await wait("http://127.0.0.1:59888/");
  const invite = await owner.functions.invoke("invite", {
    headers: { Origin: base },
    body: {
      organisationId: orgA,
      name: "Demo Assistant",
      email: "sample.assistant@example.com",
      role: "staff",
    },
  });
  if (invite.error)
    throw Error("Invitation failed " + invite.error.context?.status);
  assert.equal(invite.data.requested, true);
  assert.equal(
    unwrap(
      await owner.from("profiles").select("id").eq("name", "Demo Assistant"),
    ).length,
    1,
  );
  console.log("PASS real local Edge handler and profile provisioning");
  browser = await chromium.launch({
    executablePath: await chrome.executablePath(),
  });
  const page = await browser.newPage({ viewport: { width: 360, height: 820 } });
  page.setDefaultTimeout(14000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const fill = (label, value) =>
    page.getByLabel(label, { exact: true }).fill(value);
  async function signIn(i) {
    await page.goto(base);
    await fill("Email", users[i].email);
    await fill("Password", users[i].password);
    await button("Sign in").click();
  }
  for (const [i, name, other] of [
    [0, "Aaroh Electricals", "Aster Tools"],
    [1, "Kaveri Hardware", "Lotus Light House"],
  ]) {
    await signIn(i);
    await page.getByText(name, { exact: true }).waitFor();
    await button("Bills").click();
    await page.locator("button.row").first().waitFor();
    assert.equal(await page.getByText(other).count(), 0);
    await page.screenshot({
      path: "evidence/staff-" + (i ? "B" : "A") + ".png",
      fullPage: true,
    });
    await button("Account").click();
    await button("Sign out").click();
    await button("Sign in").waitFor();
  }
  console.log("PASS real browser sign-in, two workspaces and sign-out");
  await signIn(2);
  await button("Team").click();
  await page.getByText("Demo Assistant").waitFor();
  await page.screenshot({ path: "evidence/owner.png", fullPage: true });
  await button("Close").click();
  await button("Account").click();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  console.log("PASS Owner sees invited Staff in Team");
  await signIn(4);
  await page.getByLabel("Verification code").waitFor();
  if (otp.generate() === initialCode) await sleep(31000 - (Date.now() % 30000));
  await fill("Verification code", otp.generate());
  await button("Verify").click();
  await button("Aaroh Electricals").click();
  await page.getByText("Lotus Light House").waitFor();
  await button("Organisations").click();
  await button("Kaveri Hardware").click();
  await page.getByText("Aster Tools").waitFor();
  assert.equal(await page.getByText("Lotus Light House").count(), 0);
  await page.screenshot({ path: "evidence/admin.png", fullPage: true });
  console.log("PASS Admin MFA through browser, old scope cleared");
  await page.goto(base);
  await button("Forgot password?").click();
  await fill("Email", users[0].email);
  await button("Send reset link").click();
  for (let i = 0; i < 50 && inbox.length < 2; i++) await sleep(180);
  assert.equal(inbox.length, 2);
  const recovery = inbox[1].html
    .match(/href="([^"]+)"/)[1]
    .replaceAll("&amp;", "&");
  assert.equal(new URL(recovery).origin, "http://127.0.0.1:59998");
  await page.goto(recovery);
  users[0].password = secret();
  await fill("New password", users[0].password);
  await fill("Confirm new password", users[0].password);
  await button("Update password").click();
  await button("Sign in").waitFor();
  await login(0);
  console.log(
    "PASS mail captured locally, recovery link, password update and re-login",
  );
  await page.goto(base);
  await fill("Email", users[5].email);
  await fill("Password", users[5].password);
  await button("Sign in").click();
  await page.getByText(/Account unavailable/).waitFor();
  assert.equal(await page.locator("button.row").count(), 0);
  console.log("PASS inactive user blocked in browser");
  const restart = async () => {
    start("bash", ["tests/live/auth.sh"], {
      DATABASE_URL: conn("supabase_auth_admin"),
      JWT_SECRET: key,
    });
    await wait("http://127.0.0.1:59998/health");
    start("tests/live/.bin/postgrest", [], {
      PGRST_DB_URI: conn("authenticator"),
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: key,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: "55433",
      PGRST_DB_POOL: "5",
    });
    await wait("http://127.0.0.1:55433/");
  };
  await drill({
    db,
    pg,
    options,
    root: rootDir,
    org: orgA,
    actor: users[0].id,
    login,
    otp,
    factor,
    unwrap,
    services: [...kids],
    restart,
  });
  console.log("ALL LIVE CHECKS PASSED");
} finally {
  await browser?.close();
  await vite?.close();
  for (const p of kids) p.kill();
  mail?.close();
  await db?.end();
  await pg.stop();
  rmSync(rootDir, { recursive: true, force: true });
}
