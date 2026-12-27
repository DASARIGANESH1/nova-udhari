import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, it, afterAll, expect } from "vitest";
const db = new PGlite();
beforeAll(async () => {
  for (const p of [
    "tests/bootstrap.sql",
    ...readdirSync("supabase/migrations")
      .sort()
      .map((f) => "supabase/migrations/" + f),
    "tests/seed.sql",
  ])
    await db.exec(readFileSync(p, "utf8"));
}, 60000);
afterAll(() => db.close());
const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
function query(n: number, sql: string, args: any[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: id(n), aal: "aal2", session_id: id(30) }),
    ]);
    return (await tx.query<any>(sql, args)).rows[0]?.r;
  });
}
const state = (n: number) => query(n, "select nova_snapshot() as r");
const manage = (n: number, action: string, other: any = {}) =>
  query(n, "select nova_manage($1::jsonb) as r", [
    JSON.stringify({ org: id(1), action, ...other }),
  ]);
it("dashboard agrees with manual total and scoped export", async () => {
  const a = await state(13);
  expect(a.today.reduce((s: number, c: any) => s + c.net, 0)).toBe(13175000);
  expect(a.today.reduce((s: number, c: any) => s + c.ageing[0], 0)).toBe(
    13175000,
  );
  await expect(manage(11, "settings")).rejects.toMatchObject({ code: "42501" });
  await expect(manage(13, "export")).rejects.toMatchObject({ code: "42501" });
  await query(15, "select switch_organisation($1)", [id(1)]);
  const exported = await manage(15, "export");
  expect(exported.invoices).toHaveLength(6);
  expect(
    exported.customers.every((c: any) => c.organisation_id === id(1)),
  ).toBe(true);
});
it("owner settings and templates persist, admin correction preserves alias", async () => {
  const a = await state(13);
  await manage(13, "settings", {
    name: "Fictional",
    days: 70,
    credit: 15,
    opens: 4,
    templates: a.templates,
  });
  expect((await state(11)).org.business_name).toBe("Fictional");
  await query(15, "select switch_organisation($1)", [id(1)]);
  await manage(15, "correct", {
    id: a.customers[0].id,
    name: "Corrected Demo",
  });
  expect(
    (await state(11)).customer_aliases.some(
      (x: any) => x.alias_name === a.customers[0].name,
    ),
  ).toBe(true);
});
it("restore lock prevents generating reminders", async () => {
  const a = await state(11);
  const request = () =>
    query(11, "select nova_followup($1) as r", [
      JSON.stringify({
        id: a.today.find((c: any) => !c.blocked).id,
        org: id(1),
        action: "preview",
      }),
    ]);
  expect((await request()).message).toBeTruthy();
  await db.exec("update nova_private.recovery set locked=true");
  await expect(request()).rejects.toThrow(/paused/);
  await db.exec("update nova_private.recovery set locked=false");
});
it("requires confirmation, keeps permanent STOP after customer deletion and isolates organisation removal", async () => {
  await query(15, "select switch_organisation($1)", [id(1)]);
  const a = await state(15);
  const victim = a.customers.find((c: any) => c.mobile === "910000000001");
  await expect(
    manage(15, "delete_customer", { id: victim.id }),
  ).rejects.toThrow();
  await manage(15, "delete_customer", { id: victim.id, confirm: "DELETE" });
  expect((await state(11)).stopped_numbers).toHaveLength(1);
  await manage(15, "delete_organisation", { confirm: "DELETE" });
  expect(await state(11)).toBeNull();
  expect((await state(12)).customers).toHaveLength(6);
});
