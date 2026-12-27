import { afterEach, describe, expect, it, vi } from "vitest";
import { makeInviteHandler } from "../backend/supabase/functions/invite/handler";

const origin = "https://example.invalid";
const table = (item: unknown) => ({
  select() {
    return this;
  },
  eq() {
    return this;
  },
  single() {
    return { data: item };
  },
  maybeSingle() {
    return { data: item };
  },
});

function fixture(role = "owner", aal = "aal1") {
  const actor = {
    id: "person",
    active: true,
    role,
    organisation_id: role === "admin" ? null : "A",
  };
  const caller = {
    auth: {
      getUser: () => ({ data: { user: actor } }),
      getClaims: () => ({ data: { claims: { aal } } }),
    },
    from: (name: string) => table(name === "profiles" ? actor : { id: "A" }),
    rpc: vi.fn().mockResolvedValue({ error: null }),
  };
  const admin = {
    createUser: vi.fn().mockResolvedValue({ data: { user: { id: "new" } } }),
    deleteUser: vi.fn().mockResolvedValue({ error: null }),
  };
  const service = {
    from: () => table(null),
    auth: {
      admin,
      resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
    },
  };
  const factory = vi
    .fn()
    .mockReturnValueOnce(caller)
    .mockReturnValueOnce(service);
  const handler = makeInviteHandler(factory, origin, origin, "", "");
  const invite = (overrides = {}) =>
    handler(
      new Request(origin, {
        method: "POST",
        headers: {
          Origin: origin,
          Authorization: "Bearer " + crypto.randomUUID(),
        },
        body: JSON.stringify({
          name: "Demo User",
          email: "sample@example.invalid",
          role: "staff",
          organisationId: "A",
          ...overrides,
        }),
      }),
    );
  return { invite, admin, caller, service };
}

describe("Supabase invitation handler with simulated SDK", () => {
  it("binds staff identity to the caller and selected organisation before requesting email", async () => {
    const { invite, admin, caller, service } = fixture();
    expect((await invite()).status).toBe(200);
    expect(admin.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        app_metadata: {
          nova_inviter: "person",
          nova_org: "A",
          nova_role: "staff",
        },
      }),
    );
    expect(caller.rpc).toHaveBeenCalledWith("provision_profile", {
      p_id: "new",
      p_org: "A",
      p_name: "Demo User",
      p_role: "staff",
    });
    expect(service.auth.resetPasswordForEmail).toHaveBeenCalledOnce();
  });
  it.each([
    ["owner", "aal1", "owner", "A"],
    ["admin", "aal1", "staff", "A"],
    ["staff", "aal1", "staff", "A"],
    ["owner", "aal1", "staff", "B"],
  ])(
    "rejects %s %s inviting %s in %s",
    async (actor, level, role, organisationId) => {
      const { invite, admin } = fixture(actor, level);
      expect((await invite({ role, organisationId })).status).toBe(403);
      expect(admin.createUser).not.toHaveBeenCalled();
    },
  );
  it("cleans up an unlinked identity on failure and suppresses email", async () => {
    const { invite, admin, caller, service } = fixture("admin", "aal2");
    caller.rpc.mockResolvedValue({ error: true });
    expect((await invite({ role: "owner" })).status).toBe(409);
    expect(admin.deleteUser).toHaveBeenCalledWith("new");
    expect(service.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

const mock = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock("@supabase/supabase-js", () => mock);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("production adapter requests authenticator verification before reading Admin scope (simulated SDK)", async () => {
  vi.stubGlobal("location", new URL(origin));
  const actor = { id: "person", role: "admin", active: true };
  const db = {
    auth: {
      getSession: () => ({ data: { session: { user: actor } } }),
      mfa: {
        getAuthenticatorAssuranceLevel: () => ({
          data: { currentLevel: "aal1" },
        }),
        listFactors: () => ({ data: { totp: [{ id: "enrolled" }] } }),
      },
    },
    from: vi.fn().mockReturnValue(table(actor)),
    rpc: vi.fn(),
  };
  mock.createClient.mockReturnValue(db);
  const { request } = await import("../frontend/src/supabase");
  expect((await request("init", {})).screen).toBe("mfa");
  expect(db.rpc).not.toHaveBeenCalled();
  expect(db.from.mock.calls).toEqual([["profiles"]]);
});

it("handles the recovery callback, updates the password and signs out (simulated SDK)", async () => {
  vi.stubGlobal("location", new URL(origin + "/#type=recovery"));
  const actor = { id: "sample", role: "staff", active: true };
  const auth = {
    getSession: () => ({ data: { session: { user: actor } } }),
    mfa: {
      getAuthenticatorAssuranceLevel: () => ({
        data: { currentLevel: "aal1", nextLevel: "aal1" },
      }),
    },
    updateUser: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
  mock.createClient.mockReturnValue({ auth, from: () => table(actor) });
  const { request } = await import("../frontend/src/supabase");
  expect((await request("init", {})).screen).toBe("reset");
  const password = crypto.randomUUID();
  expect((await request("reset", { password })).screen).toBe("login");
  expect(auth.updateUser).toHaveBeenCalledWith({ password });
  expect(auth.signOut).toHaveBeenCalledOnce();
});
it("returns a generic reset notice and redirects to the app origin (simulated SDK)", async () => {
  vi.stubGlobal("location", new URL(origin));
  const resetPasswordForEmail = vi.fn().mockResolvedValue({ error: null });
  mock.createClient.mockReturnValue({ auth: { resetPasswordForEmail } });
  const { request } = await import("../frontend/src/supabase");
  const email = "staff@example.invalid";
  expect((await request("forgot", { email })).notice).toContain(
    "If your account exists",
  );
  expect(resetPasswordForEmail).toHaveBeenCalledWith(email, {
    redirectTo: origin + "/",
  });
});
