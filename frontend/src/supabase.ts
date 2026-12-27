import { createClient } from "@supabase/supabase-js";
import type { Payload, RequestAction, State } from "./api";

let recovering =
  new URLSearchParams(location.hash.slice(1)).get("type") === "recovery";
const client = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      flowType: "implicit",
      detectSessionInUrl: (_, params) => params.type === "recovery",
    },
  },
);
let factor: { id: string; qr?: string } | undefined;
const login = (notice?: string): State => ({
  demo: false,
  screen: "login",
  notice,
});
const dbFailure = () =>
  Error("Unable to complete this request. Check your access and try again.");

async function logout() {
  factor = undefined;
  recovering = false;
  const result = await client.auth.signOut({ scope: "local" });
  if (result.error) location.replace("/");
  return login();
}

async function secondStep(): Promise<State> {
  if (!factor) {
    const { data, error } = await client.auth.mfa.listFactors();
    if (error) throw dbFailure();
    if (data.totp.length) {
      factor = { id: data.totp[0].id };
    } else {
      const enrolled = await client.auth.mfa.enroll({
        factorType: "totp",
        issuer: "Nova Udhari",
        friendlyName: "Nova " + Date.now(),
      });
      if (enrolled.error) throw Error("Could not start authenticator setup.");
      factor = { id: enrolled.data.id, qr: enrolled.data.totp.qr_code };
    }
  }
  return { screen: "mfa", demo: false, qr: factor.qr };
}

async function workspace(): Promise<State> {
  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session) {
    recovering = false;
    return login();
  }
  const { data: profile, error } = await client
    .from("profiles")
    .select("id,name,role,active")
    .eq("id", session.user.id)
    .maybeSingle();
  if (error) throw dbFailure();
  if (!profile?.active) {
    await logout();
    return login(
      "Account unavailable. Contact your organisation administrator.",
    );
  }
  const { data: level, error: levelError } =
    await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (levelError) throw dbFailure();
  if (
    level.currentLevel !== "aal2" &&
    (profile.role === "admin" || level.nextLevel === "aal2")
  ) {
    return secondStep();
  }
  if (recovering) return { demo: false, screen: "reset" };
  const state: State = {
    demo: false,
    screen: "workspace",
    user: { id: profile.id, name: profile.name, role: profile.role },
  };
  if (profile.role === "admin") {
    const list = await client.rpc("list_organisations");
    if (list.error) throw dbFailure();
    state.orgs = list.data;
  }
  const selected = await client
    .from("organisations")
    .select("id,name")
    .maybeSingle();
  if (selected.error || (!selected.data && profile.role !== "admin"))
    throw dbFailure();
  if (!selected.data) return state;
  state.org = selected.data;
  const snapshot = await client.rpc("nova_snapshot");
  if (snapshot.error || snapshot.data?.org?.id !== selected.data.id)
    throw dbFailure();
  state.data = { ...snapshot.data, demo: false };
  state.customers = snapshot.data.customers;
  if (profile.role !== "staff") {
    const staff = await client
      .from("profiles")
      .select("id,name,active")
      .eq("organisation_id", selected.data.id)
      .eq("role", "staff")
      .order("name");
    if (staff.error) throw dbFailure();
    state.staff = staff.data;
  }
  return state;
}

export async function request(
  action: RequestAction,
  data: Payload,
): Promise<State> {
  const email = String(data.email ?? "").trim();
  const password = String(data.password ?? "");
  switch (action) {
    case "demo":
      throw dbFailure();
    case "logout":
      return logout();
    case "login": {
      recovering = false;
      factor = undefined;
      const result = await client.auth.signInWithPassword({ email, password });
      if (result.error)
        throw Error("Check your email and password and try again.");
      break;
    }
    case "forgot": {
      const result = await client.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + "/",
      });
      if (result.error)
        throw Error("Please wait before requesting another link.");
      return login(
        "If your account exists, check your email for a reset link.",
      );
    }
    case "reset": {
      if (!recovering) throw Error("Request a new reset link.");
      if (password.length < 12) throw Error("Use at least 12 characters.");
      const result = await client.auth.updateUser({ password });
      if (result.error)
        throw Error(
          "Unable to change password. Choose a new password or request another link.",
        );
      await logout();
      return login("Password updated. Sign in to continue.");
    }
    case "verify": {
      if (!factor) throw Error("Please sign in again.");
      const result = await client.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: String(data.code),
      });
      if (result.error)
        throw Error("Check the latest code in your authenticator.");
      factor = undefined;
      break;
    }
    case "create":
    case "switch": {
      let id = data.id;
      if (action === "create") {
        const created = await client.rpc("create_organisation", {
          p_name: data.name,
        });
        if (created.error) throw dbFailure();
        id = created.data;
      }
      const result = await client.rpc("switch_organisation", { p_org: id });
      if (result.error) throw dbFailure();
      break;
    }
    case "active": {
      const result = await client.rpc("set_staff_active", {
        p_id: data.id,
        p_active: data.active,
      });
      if (result.error) throw dbFailure();
      break;
    }
    case "invite": {
      const selected = await client.from("organisations").select("id").single();
      if (selected.error) throw dbFailure();
      const result = await client.functions.invoke("invite", {
        body: {
          organisationId: selected.data.id,
          name: data.name,
          role: data.role,
          email,
        },
      });
      if (result.error)
        throw Error(
          "Could not invite this user. Check the address and your access.",
        );
      const next = await workspace();
      next.notice = result.data.requested
        ? "Account created. Ask the user to check their inbox."
        : "Account created. Ask the user to request a password reset from sign-in.";
      return next;
    }
  }
  return workspace();
}

export async function operation(name: string, p: Record<string, unknown>) {
  const { data, error } = await client.rpc(name, { p });
  if (error)
    throw Error(
      error.code === "P0001"
        ? error.message
        : "Check your access and the values entered.",
    );
  return data;
}
