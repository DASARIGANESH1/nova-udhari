import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, it } from "vitest";

const db = new PGlite();
const uid = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const tables = [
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
];
beforeAll(async () => {
  for (const file of [
    "tests/bootstrap.sql",
    "supabase/migrations/20261226000100_foundation.sql",
    "tests/seed.sql",
  ])
    await db.exec(readFileSync(file, "utf8"));
}, 60000);
afterAll(async () => {
  await db.close();
});

function request(
  actor: number,
  sql: string,
  args: unknown[] = [],
  aal = "aal1",
  session = 40,
) {
  return db.transaction(async (tx) => {
    await tx.exec(
      actor ? "set local role authenticated" : "set local role anon",
    );
    const claims = { sub: uid(actor), aal, session_id: uid(session) };
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify(claims),
    ]);
    return (await tx.query(sql, args)).rows;
  });
}
it.each(tables)(
  "%s restricts reads to active members and denies direct writes",
  async (t) => {
    const col = t === "organisations" ? "id" : "organisation_id";
    for (const org of [1, 2]) {
      const rows = await request(
        10 + org,
        "select distinct " + col + " as org from " + t,
      );
      expect(rows).toEqual(t === "audit_log" ? [] : [{ org: uid(org) }]);
    }
    expect(await request(16, "select * from " + t)).toEqual([]);
    await expect(request(0, "select * from " + t)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(request(13, "delete from " + t)).rejects.toMatchObject({
      code: "42501",
    });
  },
);
it("requires MFA, isolates admin sessions and preserves switch history", async () => {
  const select = "select id from organisations";
  const change = "select switch_organisation($1)";
  for (const actor of [11, 13, 15, 16]) {
    await expect(request(actor, change, [uid(1)])).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      request(actor, "select * from list_organisations()"),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      request(actor, "select create_organisation('Demo')"),
    ).rejects.toMatchObject({ code: "42501" });
  }
  expect(await request(15, select, [], "aal2")).toEqual([]);
  for (const org of [1, 2]) {
    await request(15, change, [uid(org)], "aal2");
    expect(await request(15, select, [], "aal2")).toEqual([{ id: uid(org) }]);
    expect(await request(15, select, [], "aal2", 41)).toEqual([]);
    expect(await request(15, select)).toEqual([]);
    expect(
      await request(
        15,
        "select organisation_id from audit_log where action_code='organisation_switched'",
        [],
        "aal2",
      ),
    ).toEqual([{ organisation_id: uid(org) }]);
  }
  await request(15, "select create_organisation('Third Demo')", [], "aal2");
  expect(
    await request(15, "select * from list_organisations()", [], "aal2"),
  ).toHaveLength(3);
});
it("only own staff can be suspended by an owner and access changes immediately", async () => {
  const change = "select set_staff_active($1,$2)";
  for (const [actor, target] of [
    [11, 11],
    [13, 12],
    [13, 13],
    [15, 11],
  ])
    await expect(
      request(actor, change, [uid(target), false]),
    ).rejects.toMatchObject({ code: "42501" });
  await request(13, change, [uid(11), false]);
  expect(await request(11, "select * from customers")).toEqual([]);
  await request(13, change, [uid(11), true]);
  expect(await request(11, "select * from customers")).toHaveLength(6);
});
it("checks the server-created invite and owner permissions before provisioning", async () => {
  const provision = "select provision_profile($1,$2,'Sample',$3)";
  await db.query(
    "insert into auth.users(id,raw_app_meta_data) values($1,$2::jsonb)",
    [
      uid(50),
      JSON.stringify({
        nova_inviter: uid(13),
        nova_org: uid(1),
        nova_role: "staff",
      }),
    ],
  );
  for (const [actor, org, role] of [
    [13, 1, "owner"],
    [13, 1, "admin"],
    [13, 2, "staff"],
    [11, 1, "staff"],
  ] as const)
    await expect(
      request(actor, provision, [uid(50), uid(org), role]),
    ).rejects.toMatchObject({ code: "42501" });
  await request(13, provision, [uid(50), uid(1), "staff"]);
  expect(await request(50, "select id from organisations")).toEqual([
    { id: uid(1) },
  ]);
});
it("enforces role and tenant invariants independently of the application", async () => {
  await expect(
    db.query("update profiles set organisation_id=null where id=$1", [uid(13)]),
  ).rejects.toMatchObject({ code: "23514" });
  await expect(
    db.query("update profiles set organisation_id=$1 where id=$2", [
      uid(1),
      uid(15),
    ]),
  ).rejects.toMatchObject({ code: "23514" });
  await expect(
    db.query(
      "update invoices set customer_id=(select id from customers where organisation_id=$1 limit 1) where organisation_id=$2",
      [uid(1), uid(2)],
    ),
  ).rejects.toMatchObject({ code: "23503" });
  await expect(
    db.query("update activities set type='sent'"),
  ).rejects.toMatchObject({ code: "23514" });
});

it("uses stored role and organisation even when optional user metadata differs", async () => {
  await db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    const claims = {
      sub: uid(11),
      session_id: uid(67),
      aal: "aal1",
      user_metadata: { role: "owner", organisation_id: uid(2) },
    };
    await tx.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify(claims),
    ]);
    expect((await tx.query("select id from organisations")).rows).toEqual([
      { id: uid(1) },
    ]);
    expect((await tx.query("select id,role from profiles")).rows).toEqual([
      { id: uid(11), role: "staff" },
    ]);
  });
});
it("reserves profile and tenant assignments for authorised server workflows", async () => {
  expect(
    await request(
      11,
      `select has_table_privilege('public.profiles','UPDATE') as editable,
      has_table_privilege('public.organisations','INSERT') as creatable`,
    ),
  ).toEqual([{ editable: false, creatable: false }]);
});
