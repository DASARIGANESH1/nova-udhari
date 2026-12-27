import { createClient } from "npm:@supabase/supabase-js@2.121.0"

import { makeInviteHandler } from "./handler.ts"

const origin = Deno.env.get("APP_ORIGIN")
const url = Deno.env.get("SUPABASE_URL")!
const anonKey = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default
  ?? Deno.env.get("SUPABASE_ANON_KEY")
const serviceKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default
  ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
if (!anonKey || !serviceKey) throw new Error("Missing Supabase runtime keys")
Deno.serve(makeInviteHandler(createClient, origin, url, anonKey, serviceKey))
