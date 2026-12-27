import { TOTP } from "otpauth";
export function makeHandler(db) {
  const uuid = (id) => "00000000-0000-4000-8000-0000000000" + id;
  const login = { demo: true, screen: "login" };
  const invalid = () => {
    throw Error("Denied");
  };
  async function handle(action, d, s) {
    if (action === "logout") {
      s.uid = null;
      return login;
    }
    if (action === "forgot")
      return {
        ...login,
        notice: "Email recovery requires Supabase. Use a demo account here.",
      };
    if ((action === "init" && !("uid" in s)) || action === "demo") {
      const id = action === "init" ? "11" : d.id;
      if (!["11", "12", "13", "14", "15"].includes(id)) invalid();
      Object.assign(s, {
        uid: uuid(id),
        sid: crypto.randomUUID(),
        aal: "aal1",
        otp: new TOTP(),
        org: null,
      });
    }
    if (!s.uid && action === "init") return login;
    if (
      !s.uid ||
      ![
        "init",
        "demo",
        "verify",
        "switch",
        "create",
        "invite",
        "rpc",
        "active",
      ].includes(action)
    )
      invalid();
    if (s.uid === uuid("15") && s.aal !== "aal2") {
      if (
        action === "verify" &&
        typeof d.code === "string" &&
        s.otp.validate({ token: d.code, window: 1 }) !== null
      )
        s.aal = "aal2";
      else if (["demo", "init"].includes(action))
        return {
          demo: true,
          screen: "mfa",
          notice: "Demo verification code · " + s.otp.generate(),
        };
      else invalid();
    }
    return db.transaction(async (tx) => {
      const query = async (sql, args = []) => (await tx.query(sql, args)).rows;
      const newId = crypto.randomUUID();
      if (action === "invite") {
        if (!/^\S+@\S+\.\S+$/.test(d.email) || !s.org) invalid();
        await query(
          "insert into auth.users(id,raw_app_meta_data) values ($1,$2::jsonb)",
          [
            newId,
            JSON.stringify({
              nova_inviter: s.uid,
              nova_org: s.org,
              nova_role: d.role,
            }),
          ],
        );
      }
      await tx.exec("set local role authenticated");
      await query("select set_config('request.jwt.claims',$1,true)", [
        JSON.stringify({ sub: s.uid, aal: s.aal, session_id: s.sid }),
      ]);
      const [user] = await query(
        "select id,name,role from profiles where id=$1 and active",
        [s.uid],
      );
      if (!user) invalid();
      if (action === "rpc") {
        if (
          ![
            "nova_contact",
            "nova_import",
            "nova_followup",
            "nova_manage",
          ].includes(d.name)
        )
          invalid();
        try {
          return (
            await query("select public." + d.name + "($1::jsonb) as result", [
              JSON.stringify(d.p),
            ])
          )[0].result;
        } catch (err) {
          if (err.code === "P0001") return { error: err.message };
          throw err;
        }
      }
      let notice;
      if (action === "active")
        await query("select public.set_staff_active($1,$2)", [d.id, d.active]);
      if (action === "invite") {
        await query("select public.provision_profile($1,$2,$3,$4)", [
          newId,
          s.org,
          d.name,
          d.role,
        ]);
        notice = "Demo profile added. No email was sent.";
      }
      if (action === "create" || action === "switch") {
        const id =
          action === "create"
            ? (
                await query("select public.create_organisation($1) as id", [
                  d.name,
                ])
              )[0].id
            : d.id;
        await query("select public.switch_organisation($1)", [id]);
      }
      const orgs =
        user.role === "admin"
          ? await query(
              "select id,name from public.list_organisations() order by name",
            )
          : [];
      const [org] = await query("select id,name from organisations");
      s.org = org?.id;
      const staff =
        org && user.role !== "staff"
          ? await query(
              "select id,name,active from profiles where role='staff' order by name",
            )
          : [];
      const data = org
        ? (await query("select public.nova_snapshot() as data"))[0].data
        : null;
      if (data) data.demo = true;
      return {
        data,
        customers: data?.customers ?? [],
        demo: true,
        screen: "workspace",
        user,
        org,
        orgs,
        staff,
        notice,
      };
    });
  }
  return handle;
}
