// Disposable Linux test only. No input path or connection to a deployed database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

export async function drill({
  db,
  pg,
  options,
  root,
  org,
  actor,
  login,
  otp,
  factor,
  unwrap,
  services,
  restart,
}) {
  const key = randomBytes(32);
  function save(name, bytes) {
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
    writeFileSync(
      root + "/" + name,
      Buffer.concat([iv, cipher.getAuthTag(), body]),
      { mode: 0o600 },
    );
  }
  function read(name) {
    const raw = readFileSync(root + "/" + name),
      d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]);
  }
  const counts =
    "select count(*)::int bills,sum(pending_paise)::text paise,(select count(*) from mobile_consents) consents,(select count(*) from activities where type='promised') promises,(select count(*) from invoices where dispute_open) disputes from invoices";
  const client = await login(0);
  const rpc = async (name, p) =>
    unwrap(await client.rpc(name, { p: { ...p, org } }));
  const rows = Array.from({ length: 2000 }, (_, i) => ({
    name: "Demo " + (i % 200),
    number: String(i),
    date: "01-01-2025",
    pending: 1000 + i,
  }));
  const reportDate = new Date().toISOString().slice(0, 10);
  const started = performance.now();
  assert.equal((await rpc("nova_import", { rows, reportDate })).accepted, 2000);
  const imported = performance.now();
  const data = unwrap(await client.rpc("nova_snapshot"));
  console.log(
    "2000 accepted via PostgREST in ms",
    Math.round(imported - started),
    "snapshot ms",
    Math.round(performance.now() - imported),
  );
  const find = (name) => data.customers.find((c) => c.name === name);
  await rpc("nova_followup", {
    id: find("Demo 0").id,
    action: "promised",
    promised_date: reportDate,
    promised_paise: 2000,
  });
  await rpc("nova_followup", {
    id: find("Demo 1").id,
    action: "disputed",
    invoice_id: find("Demo 1").invoices[0].id,
    note: "Sample dispute",
  });
  const expected = (await db.query(counts)).rows[0];
  assert.equal(expected.promises, "1");
  assert.equal(expected.disputes, "1");
  await db.query("update nova_private.recovery set locked=true");
  for (const p of services) p.kill();
  await db.end();
  await pg.stop();
  const time = new Date();
  save(
    "archive",
    execFileSync("tar", ["-czf", "-", "-C", options.databaseDir, "."], {
      maxBuffer: 128 * 1024 * 1024,
    }),
  );
  console.log("Encrypted cold backup", time.toISOString(), expected);
  // Simulate two events later than the backup in the source database.
  await pg.start();
  const original = pg.getPgClient("postgres", "127.0.0.1");
  await original.connect();
  const victim = find("Demo 2").id;
  await original.query(
    "insert into stopped_numbers(organisation_id,mobile,recorded_by,source) values($1,'910000000002',$2,'Demo')",
    [org, actor],
  );
  await original.query(
    "insert into nova_private.deletions(kind,org,target,actor) values('customer',$1,$2,$3)",
    [org, victim, actor],
  );
  await original.query("select nova_private.erase('customer',$1,$2)", [
    org,
    victim,
  ]);
  const desired = (await original.query(counts)).rows[0];
  const manifest = (
    await original.query(
      "select jsonb_build_object('stops',(select jsonb_agg(s) from stopped_numbers s),'deleted',(select jsonb_agg(d) from nova_private.deletions d)) doc",
    )
  ).rows[0].doc;
  save("manifest", JSON.stringify(manifest));
  await original.end();
  await pg.stop();
  const start = Date.now(),
    dest = root + "/restored";
  mkdirSync(dest, { mode: 0o700 });
  execFileSync("tar", ["-xzf", "-", "-C", dest], { input: read("archive") });
  const restored = new EmbeddedPostgres({ ...options, databaseDir: dest });
  await restored.start();
  const conn = restored.getPgClient("postgres", "127.0.0.1");
  await conn.connect();
  try {
    assert.deepEqual((await conn.query(counts)).rows[0], expected);
    assert.equal(
      (await conn.query("select locked from nova_private.recovery")).rows[0]
        .locked,
      true,
    );
    await conn.query("begin");
    await conn.query(
      readFileSync("backend/scripts/reconcile.sql", "utf8").replace(
        "MANIFEST_PARAMETER",
        "$1",
      ),
      [read("manifest").toString()],
    );
    assert.deepEqual((await conn.query(counts)).rows[0], desired);
    assert.equal(
      (
        await conn.query(
          "select count(*)::int n from stopped_numbers where mobile='910000000002' and organisation_id=$1",
          [org],
        )
      ).rows[0].n,
      1,
    );
    await conn.query("commit");
    await restart();
    const a = await login(0),
      b = await login(1),
      admin = await login(4);
    const scoped = unwrap(await a.rpc("nova_snapshot"));
    assert.equal(scoped.org.id, org);
    assert(!scoped.customers.some((c) => c.id === victim));
    assert(scoped.today.find((c) => c.name === "Lotus Light House").stopped);
    assert.notEqual(unwrap(await b.rpc("nova_snapshot")).org.id, org);
    assert.equal((await admin.rpc("list_organisations")).error?.code, "42501");
    await new Promise((r) => setTimeout(r, 31000 - (Date.now() % 30000)));
    unwrap(
      await admin.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: otp.generate(),
      }),
    );
    assert.equal(unwrap(await admin.rpc("list_organisations")).length, 2);
    await conn.query("update nova_private.recovery set locked=false");
    console.log(
      "RESTORE PASS",
      new Date().toISOString(),
      "elapsed ms",
      Date.now() - start,
      "verified totals, Auth, MFA, policies, STOP, deletion. Missing expected records: 0",
    );
  } finally {
    await conn.end();
    await restored.stop();
  }
}
