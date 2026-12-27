import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { makeInviteHandler } from "../../backend/supabase/functions/invite/handler.ts";
const origin = "http://127.0.0.1:5173";
Deno.serve(
  { hostname: "127.0.0.1", port: 59888 },
  makeInviteHandler(
    createClient,
    origin,
    origin,
    Deno.env.get("ANON")!,
    Deno.env.get("SERVICE")!,
  ),
);
