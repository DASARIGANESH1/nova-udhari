import * as XLSX from "xlsx";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, it } from "vitest";

const db = new PGlite();
const uid = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const org = uid(1);
beforeAll(async () => {
  for (const file of [
    "tests/bootstrap.sql",
    "supabase/migrations/20261226000100_foundation.sql",
    "supabase/migrations/20261226000200_import.sql",
    "tests/seed.sql",
  ])
    await db.exec(readFileSync(file, "utf8"));
}, 60000);
afterAll(async () => {
  await db.close();
});

async function rpc(payload: any, actor = 11) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: uid(actor), aal: "aal1" }),
    ]);
    const fn = payload.action ? "nova_contact" : "nova_import";
    return (
      await tx.query<{ r: any }>("select " + fn + "($1::jsonb) r", [
        JSON.stringify({ org, ...payload }),
      ])
    ).rows[0].r;
  });
}
const row = {
  row: 2,
  name: "Luna Lab",
  number: "0001",
  date: "01-May-20",
  pending: "₹1,200.50",
  mobile: "01234567890",
};
const report = {
  reportDate: "2020-10-01",
  rows: [
    row,
    { ...row, row: 3, date: "02/05/2020", pending: "-90.15" },
    { ...row, row: 4, date: 44011, pending: "3" },
    { ...row, row: 5, date: "31-02-2020", pending: "999" },
  ],
};
const query = async (sql: string, args: unknown[] = []) =>
  (await db.query<any>(sql, args)).rows;
it("rejects invalid scope and refuses inactive access", async () => {
  for (const actor of [12, 15, 16]) {
    await expect(rpc(report, actor)).rejects.toMatchObject({ code: "42501" });
    await expect(
      rpc({ action: "create", name: "Example" }, actor),
    ).rejects.toMatchObject({ code: "42501" });
  }
});
it("validates dates in preview and stores only accepted records and safe errors", async () => {
  const preview = await rpc({ ...report, preview: true });
  expect(preview).toMatchObject({
    accepted: 3,
    rejected: 1,
    errors: [{ row: 5, reason: "Invalid invoice date" }],
  });
  expect(
    await query("select id from customers where name='Luna Lab'"),
  ).toHaveLength(0);
  const result = await rpc(report);
  expect(result.errors).toEqual(preview.errors);
  const bills = await query(
    "select number,pending_paise::int p,due_date-invoice_date days from invoices where last_import_id=$1 order by invoice_date",
    [result.id],
  );
  expect(bills).toEqual(
    [120050, -9015, 300].map((p) => ({ p, number: "0001", days: 30 })),
  );
  expect(await rpc(report)).toMatchObject({ duplicate: true, id: result.id });
  expect(await rpc({ ...report, rows: [row] })).toMatchObject({
    needsCorrection: true,
  });
  expect((await rpc({ ...report, reportDate: "2020-09-30" })).error).toMatch(
    /older/,
  );
  expect(
    (await rpc({ ...report, rows: [row], correction: true })).accepted,
  ).toBe(1);
});
it("protects rejected bills and dispute history; only manual review confirms missing payments", async () => {
  const [c] = await query("select * from customers where name='Luna Lab'");
  expect(c.mobile).toBe("911234567890");
  const [a, b, d] = await query(
    "select * from invoices where customer_id=$1 order by invoice_date",
    [c.id],
  );
  await db.query("update invoices set status='paid_reported' where id=$1", [
    b.id,
  ]);
  await db.query(
    "update invoices set status='disputed',dispute_open=true,dispute_note='test' where id=$1",
    [d.id],
  );
  const update = { ...row, mobile: "919999999999" };
  expect(
    (
      await rpc({
        reportDate: "2020-10-02",
        full: true,
        rows: [update, { ...row, date: "invalid" }],
      })
    ).reconciled,
  ).toBe(false);
  expect(
    (await query("select status from invoices where id=$1", [b.id]))[0].status,
  ).toBe("paid_reported");
  expect(
    (
      await query("select mobile,pending_mobile from customers where id=$1", [
        c.id,
      ])
    )[0],
  ).toMatchObject({ mobile: c.mobile, pending_mobile: "919999999999" });
  const checked = await rpc({
    reportDate: "2020-10-03",
    full: true,
    rows: [row, { ...report.rows[1], pending: "invalid" }],
  });
  expect(checked.reconciled).toBe(true);
  expect(
    await query(
      "select status from invoices where customer_id=$1 order by invoice_date",
      [c.id],
    ),
  ).toEqual(
    ["open", "paid_reported", "to_verify"].map((status) => ({ status })),
  );
  await rpc({ reportDate: "2020-10-04", full: true, rows: [row] });
  await expect(
    rpc({
      action: "verify",
      decisions: [
        { id: b.id, paid: true },
        { id: a.id, paid: true },
      ],
    }),
  ).rejects.toThrow();
  expect(
    (await query("select status from invoices where id=$1", [b.id]))[0].status,
  ).toBe("to_verify");
  await rpc({
    action: "verify",
    decisions: [
      { id: b.id, paid: true },
      { id: d.id, paid: false },
    ],
  });
  expect(
    await query(
      "select status from invoices where customer_id=$1 order by invoice_date",
      [c.id],
    ),
  ).toEqual(
    ["open", "paid_confirmed", "disputed"].map((status) => ({ status })),
  );
});
it("keeps consent scoped to the exact number and respects STOP through merges and aliases", async () => {
  const { id } = await rpc({
    action: "create",
    name: "Mercury Demo",
    mobile: "9999999901",
  });
  const { id: other } = await rpc({ action: "create", name: "Mercury Store" });
  const consent = {
    action: "consent",
    id,
    mobile: "9999999901",
    date: "2020-10-01",
    source: "Invented",
  };
  expect((await rpc(consent)).ok).toBe(true);
  await rpc({ action: "mobile", id, mobile: "9999999902" });
  expect(
    await query("select mobile from mobile_consents where customer_id=$1", [
      id,
    ]),
  ).toEqual([]);
  await rpc({ action: "mobile", id, mobile: consent.mobile });
  expect(
    await query("select mobile from mobile_consents where customer_id=$1", [
      id,
    ]),
  ).toEqual([]);
  await rpc({ action: "mobile", id, mobile: "9999999902" });
  await rpc({ action: "stop", id, mobile: "9999999902" });
  expect((await rpc({ action: "merge", id, other })).error).toMatch(/Approve/);
  await rpc({ action: "merge", id, other, approved: true });
  expect(
    (
      await rpc({
        action: "bulk",
        rows: [{ name: " MERCURY STORE ", language: "hi", mobile: "" }],
      })
    ).accepted,
  ).toBe(1);
  expect(
    await query("select id,language from customers where name like 'Mercury%'"),
  ).toEqual([{ id, language: "hi" }]);
  expect((await rpc({ ...consent, mobile: "9999999902" })).error).toMatch(
    /stopped/,
  );
});
it("blocks colliding invoices on merge", async () => {
  await rpc({
    reportDate: "2020-10-05",
    rows: ["One", "Two"].map((name) => ({ ...row, name })),
  });
  const [one, two] = await query(
    "select id from customers where name in ('One','Two')",
  );
  expect(
    (await rpc({ action: "merge", approved: true, id: one.id, other: two.id }))
      .collisions,
  ).toHaveLength(1);
});
it("rolls back accepted rows, report and new contacts after unexpected SQL failure", async () => {
  await db.exec(
    "alter table invoices add constraint injected_failure check(number<>'FAIL')",
  );
  const rows = ["OK", "FAIL"].map((number) => ({
    ...row,
    number,
    name: "Transient",
  }));
  await expect(rpc({ reportDate: "2020-10-06", rows })).rejects.toMatchObject({
    code: "23514",
  });
  expect(
    await query("select 1 from customers where name='Transient'"),
  ).toHaveLength(0);
  expect(
    await query("select 1 from imports where report_date='2020-10-06'"),
  ).toHaveLength(0);
});
it("merges invoice and event links without losing a stopped number, then rematches the approved alias", async () => {
  const name = "Link Fixture";
  await rpc({
    reportDate: "2020-10-07",
    rows: [{ ...row, name, mobile: "0000000028" }],
  });
  const [old] = await query(
    "select c.id,i.id bill from customers c join invoices i on c.id=i.customer_id where c.name=$1",
    [name],
  );
  await db.query(
    "insert into activities(organisation_id,customer_id,invoice_id,user_id,type,note) values($1,$2,$3,$4,'called','Example')",
    [org, old.id, old.bill, uid(11)],
  );
  await rpc({ action: "stop", id: old.id, mobile: "0000000028" });
  const { id } = await rpc({ action: "create", name: "Canonical Fixture" });
  await rpc({ action: "merge", id, other: old.id, approved: true });
  await rpc({
    reportDate: "2020-10-08",
    rows: [{ ...row, name, mobile: "", pending: "102.34" }],
  });
  expect(
    await query(
      "select customer_id,pending_paise::int p from invoices where id=$1",
      [old.bill],
    ),
  ).toEqual([{ customer_id: id, p: 10234 }]);
  expect(
    await query("select customer_id from activities where invoice_id=$1", [
      old.bill,
    ]),
  ).toEqual([{ customer_id: id }]);
  expect(
    await query(
      "select c.id from customers c join stopped_numbers s using(organisation_id,mobile) where c.id=$1",
      [id],
    ),
  ).toHaveLength(1);
});
it("preserves the first baseline and restricts audited resets to verified admins", async () => {
  expect(
    await query(
      "select baseline_overdue_paise::int b from organisations where id=$1",
      [org],
    ),
  ).toEqual([{ b: 13175000 + 120050 - 9015 + 300 }]);
  await expect(rpc({ action: "resetBaseline" }, 13)).rejects.toMatchObject({
    code: "42501",
  });
  await db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: uid(15), aal: "aal2", session_id: uid(54) }),
    ]);
    await tx.query("select switch_organisation($1)", [org]);
    await tx.query("select nova_contact($1::jsonb)", [
      JSON.stringify({ org, action: "resetBaseline" }),
    ]);
  });
  expect(
    await query(
      "select actor_profile_id from audit_log where action_code='baseline_reset'",
    ),
  ).toEqual([{ actor_profile_id: uid(15) }]);
});
it("parses and imports the 2000-row demo workbook and preserves retry identity", async () => {
  const start = performance.now();
  const book = XLSX.read(readFileSync("../samples/Nova_Demo.xlsx"));
  const rows = XLSX.utils
    .sheet_to_json<any[]>(book.Sheets[book.SheetNames[0]], { header: 1 })
    .slice(1)
    .map(([name, number, date, pending, due, original, mobile], i) => ({
      name,
      number,
      date,
      pending,
      due,
      original,
      mobile,
      row: i + 2,
    }));
  const batch = { reportDate: "2020-10-09", rows };
  const result = await rpc(batch);
  console.log(
    "2,000-row workbook parse and database import (ms)",
    Math.round(performance.now() - start),
  );
  expect(result).toMatchObject({ accepted: 1995, rejected: 5 });
  expect(await rpc(batch)).toMatchObject({ duplicate: true, id: result.id });
  expect(
    await query(
      "select count(*)::int n,count(distinct customer_id)::int c from invoices where last_import_id=$1",
      [result.id],
    ),
  ).toEqual([{ n: 1995, c: 200 }]);
}, 30000);
