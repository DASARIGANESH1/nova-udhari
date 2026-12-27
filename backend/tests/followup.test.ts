import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, it, expect } from "vitest";
const db = new PGlite();
const org = "00000000-0000-4000-8000-000000000001",
  actor = "00000000-0000-4000-8000-000000000011";
const d = "(now() at time zone 'Asia/Kolkata')::date";
let id: string, bill: string;
beforeAll(async () => {
  for (const file of [
    "tests/bootstrap.sql",
    "supabase/migrations/20261226000100_foundation.sql",
    "supabase/migrations/20261226000300_followup.sql",
    "tests/seed.sql",
  ])
    await db.exec(readFileSync(file, "utf8"));
  await db.exec(`
 delete from public.mobile_consents;
 delete from public.stopped_numbers;
 delete from public.templates;
 delete from public.activities;
 update public.customers set mobile='910000000005' where organisation_id='${org}';
 `);
  const row = (
    await db.query<any>(
      `select id,customer_id from invoices where organisation_id='${org}' order by number limit 1`,
    )
  ).rows[0];
  id = row.customer_id;
  bill = row.id;
  await db.exec(`update invoices set pending_paise=10000,due_date=${d}-100 where id='${bill}';
 insert into invoices(organisation_id,customer_id,number,invoice_date,due_date,pending_paise,last_import_id)
 select organisation_id,customer_id,n,${d}-100,${d}-age,val,last_import_id from invoices cross join
 (values ('partial',50,25000),('recent',10,15000),('credit',0,-9000),('other-credit',0,-4000),('future',-2,2000)) x(n,age,val)
 where id='${bill}'`);
}, 60000);
afterAll(() => db.close());
async function run(action?: string, p: Record<string, unknown> = {}) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: actor, aal: "aal1" }),
    ]);
    return (
      await tx.query<any>(
        action
          ? "select nova_followup($1::jsonb) val"
          : "select nova_today() val",
        action ? [JSON.stringify({ org, id, action, ...p })] : [],
      )
    ).rows[0].val;
  });
}
const row = async () => (await run()).find((r: any) => r.id === id);
it("uses two credits against oldest eligible balances and allocates ageing without modifying originals", async () => {
  expect(await row()).toMatchObject({
    net: 37000,
    ageing: [15000, 22000, 0, 0],
    oldest: 50,
    residual: 0,
  });
  expect(
    (
      await db.query<any>(
        `select pending_paise from invoices where id='${bill}'`,
      )
    ).rows[0].pending_paise,
  ).toEqual(10000);
});
it("requires scoped consent for all reminder operations", async () => {
  for (const a of ["preview", "copy", "opened"])
    await expect(run(a)).rejects.toThrow();
  await expect(run("called", { org: actor, note: "test" })).rejects.toThrow();
  await db.exec(`insert into mobile_consents(organisation_id,customer_id,mobile,consent_date,consent_source,recorded_by)
 values ('${org}','${id}','910000000005',${d},'sample','${actor}')`);
  for (const [lang, start] of [
    ["hi", "नमस्ते"],
    ["mr", "नमस्कार"],
    ["en", "Namaste"],
  ]) {
    await db.exec(`update customers set language='${lang}' where id='${id}'`);
    const { message } = await run("preview");
    expect(message).toContain(start);
    expect(message).toContain("₹370.00");
    expect(message).toContain("partial — ₹220.00");
    expect(message).not.toContain("future");
    expect(message).not.toContain("{");
  }
});
it("preserves opened history, suppresses same-day reopens and permits undo", async () => {
  const { opened_id } = await run("opened");
  expect(await row()).toMatchObject({ today: false, opens: 1 });
  await expect(run("opened")).rejects.toThrow();
  await run("opened_undo", { related_activity_id: opened_id });
  expect(await row()).toMatchObject({ today: true, opens: 0 });
  await expect(
    run("opened_undo", { related_activity_id: opened_id }),
  ).rejects.toThrow();
});
it("resets three unanswered opens on a call and prioritises broken promises", async () => {
  await db.exec(
    `insert into activities(organisation_id,customer_id,user_id,type,created_at) select '${org}','${id}','${actor}','opened',now()-interval '1 day'*n from generate_series(1,3) n`,
  );
  expect((await row()).calls).toContain("No response");
  await expect(run("called")).rejects.toThrow();
  await run("called", { note: "Review pending" });
  expect((await row()).opens).toBe(0);
  const dt = (await db.query<any>(`select (${d}+2)::text future`)).rows[0];
  await run("promised", { promised_date: dt.future, promised_paise: 20000 });
  expect(await row()).toMatchObject({ today: false, promised: 20000 });
  await db.exec(
    `update activities set promised_date=${d}-1 where type='promised'`,
  );
  expect((await run())[0]).toMatchObject({ id, broken: true, today: true });
});
it("disputes require a note and resolution, reported bills remain unconfirmed", async () => {
  const invoice_id = (
    await db.query<any>("select id from invoices where number='partial'")
  ).rows[0].id;
  await expect(run("disputed", { invoice_id })).rejects.toThrow();
  await run("disputed", { invoice_id, note: "Check discrepancy" });
  expect(await row()).toMatchObject({ disputed: 25000, net: 12000 });
  expect((await run("preview")).message).not.toContain("partial");
  await run("resolve", { invoice_id });
  await run("paid_as_reported", { invoice_id });
  expect(
    (await db.query<any>("select status from invoices where number='partial'"))
      .rows[0].status,
  ).toBe("paid_reported");
});
it("STOP blocks all names sharing a number and excess credit is shown separately", async () => {
  await run("stop_messaging", { mobile: "910000000005" });
  expect((await run()).every((r: any) => r.stopped)).toBe(true);
  for (const a of ["preview", "copy", "opened"])
    await expect(run(a)).rejects.toThrow();
  await db.exec(
    "update invoices set pending_paise=-30000 where number='credit'",
  );
  expect(await row()).toMatchObject({ net: 0, today: false, residual: 9000 });
});
