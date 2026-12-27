import { loadEnv } from "vite";
import { spawnSync } from "node:child_process";
const values = loadEnv("production", "frontend", "VITE_");
const url = values.VITE_SUPABASE_URL || "";
const key = values.VITE_SUPABASE_PUBLISHABLE_KEY || "";
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[a-zA-Z0-9_-]{12,}$/.test(key)) {
  console.error("Hosted build stopped. Use your https://PROJECT_REF.supabase.co URL without a trailing slash and an sb_publishable_ key. See START_HERE.md.");
  process.exit(1);
}
if (Object.keys(values).some(k => !["VITE_SUPABASE_URL","VITE_SUPABASE_PUBLISHABLE_KEY"].includes(k))) {
  console.error("Remove unexpected VITE_ variables. Only the two documented public values are permitted.");
  process.exit(1);
}
const result = spawnSync(process.execPath,[process.env.npm_execpath, "run","build"],{
  stdio: "inherit", env:{...process.env,...values}
});
process.exit(result.status ?? 1);
