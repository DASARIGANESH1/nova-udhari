import type { createClient as factory } from "npm:@supabase/supabase-js@2.121.0"

const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }

export function makeInviteHandler(
  createClient: typeof factory,
  origin: string | undefined,
  url: string,
  anonKey: string,
  serviceKey: string,
) {
  return async (req: Request) => {
    if (!origin || origin !== req.headers.get("Origin")) return new Response(null, { status: 403 })
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Cache-Control": "no-store",
      "Vary": "Origin",
    }
    const fail = (status: number) =>
      Response.json({ error: "Unable to invite this user." }, { status, headers })
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers })
    if (req.method !== "POST") return fail(405)
    const authorization = req.headers.get("Authorization")
    if (!authorization?.startsWith("Bearer ")) return fail(401)
    try {
      const db = createClient(url, anonKey, {
        auth,
        global: { headers: { Authorization: authorization } },
      })
      const { data: { user }, error } = await db.auth.getUser(authorization.slice(7))
      if (error || !user) return fail(401)
      const { data: actor } = await db.from("profiles").select("role,active,organisation_id").eq(
        "id",
        user.id,
      ).single()
      if (!actor?.active || !["owner", "admin"].includes(actor.role)) return fail(403)
      const body = await req.json().catch(() => null)
      if (!body || typeof body.name !== "string" || typeof body.email !== "string") return fail(400)
      const name = body.name.trim(), email = body.email.trim(), role = body.role
      if (
        !name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ) return fail(400)
      if (role !== "staff" && !(role === "owner" && actor.role === "admin")) return fail(403)
      // RLS reveals a single authorised organisation, including Admin session scope and AAL2.
      const { data: org } = await db.from("organisations").select("id").single()
      if (!org || org.id !== body.organisationId) return fail(403)
      if (actor.role === "admin") {
        const { data: claims, error } = await db.auth.getClaims(authorization.slice(7))
        if (error || claims?.claims.aal !== "aal2") return fail(403)
      } else if (actor.organisation_id !== org.id) return fail(403)

      // First create a passwordless account with trusted server metadata. No invitation
      // is delivered until the caller's permissions are checked again inside the RPC.
      const service = createClient(url, serviceKey, { auth })
      const { data: created, error: creationError } = await service.auth.admin.createUser({
        email,
        email_confirm: true,
        app_metadata: { nova_inviter: user.id, nova_org: org.id, nova_role: role },
      })
      if (creationError || !created.user) return fail(409)
      const id = created.user.id
      try {
        const result = await db.rpc("provision_profile", {
          p_id: id,
          p_org: org.id,
          p_name: name,
          p_role: role,
        })
        if (result.error) throw Error("provision")
      } catch {
        // A lost response might hide a committed transaction. Never delete an
        // account with a profile. Otherwise remove the unlinked Auth identity.
        const { data: profile, error: checkError } = await service.from("profiles").select("id").eq(
          "id",
          id,
        ).maybeSingle()
        if (checkError) {
          console.error("PROFILE_CHECK_REQUIRED", id)
          return fail(503)
        }
        if (!profile) {
          const { error: cleanupError } = await service.auth.admin.deleteUser(id)
          if (cleanupError) console.error("AUTH_CLEANUP_REQUIRED", id)
          return fail(409)
        }
      }
      const { error: deliveryError } = await service.auth.resetPasswordForEmail(email, {
        redirectTo: origin + "/",
      })
      return Response.json({ requested: !deliveryError }, { headers })
    } catch {
      return fail(503)
    }
  }
}
