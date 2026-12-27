// Disposable, loopback-only integration preview. Never serve as a hosted auth provider.
import { PGlite } from "@electric-sql/pglite";
import { makeHandler } from "./preview/engine.mjs";
import { readFile } from "node:fs/promises";
const invalid = () => {
  throw Error("Invalid request");
};
import { randomUUID } from "node:crypto";
import { createServer, preview } from "vite";
const db = new PGlite();
for (const file of [
  "tests/bootstrap.sql",
  "supabase/migrations/20261226000100_foundation.sql",
  "supabase/migrations/20261226000200_import.sql",
  "supabase/migrations/20261226000300_followup.sql",
  "supabase/migrations/20261226000400_management.sql",
  "tests/seed.sql",
])
  await db.exec(await readFile(file, "utf8"));
const port = Number(process.env.PORT || 5173);
const sessions = new Map();
const handle = makeHandler(db);
const watch = process.argv.includes("--watch");
const app = await (watch ? createServer : preview)({
  root: "../frontend",
  server: { host: "127.0.0.1", port, strictPort: true },
  preview: { host: "127.0.0.1", port, strictPort: true },
  plugins: [
    {
      name: "loopback-api",
      [watch ? "configureServer" : "configurePreviewServer"](server) {
        server.middlewares.use("/api", async (req, res) => {
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          try {
            if (
              req.method !== "POST" ||
              !req.headers["content-type"]?.startsWith("application/json") ||
              !["localhost:" + port, "127.0.0.1:" + port].includes(
                req.headers.host,
              ) ||
              (req.headers.origin &&
                req.headers.origin !== "http://" + req.headers.host)
            )
              invalid();
            let body = "";
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 12000000) invalid();
            }
            let key = req.headers.cookie?.match(
              /(?:^|; )nova=([a-f0-9-]+)/,
            )?.[1];
            if (!sessions.has(key)) {
              key = randomUUID();
              sessions.set(key, {});
              res.setHeader(
                "Set-Cookie",
                "nova=" + key + "; HttpOnly; SameSite=Strict; Path=/",
              );
            }
            res.end(
              JSON.stringify(
                await handle(
                  req.url.slice(1),
                  JSON.parse(body),
                  sessions.get(key),
                ),
              ),
            );
          } catch (e) {
            res.statusCode = 403;
            res.end(
              JSON.stringify({
                error:
                  "Action unavailable. Check your access or choose a demo account.",
              }),
            );
          }
        });
      },
    },
  ],
});
if(watch) await app.listen();
app.printUrls();
