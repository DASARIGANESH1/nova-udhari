// Package the identical local fixture database and UI as a disposable offline reviewer.
import { build } from "esbuild";
import { readFileSync as read, writeFileSync } from "node:fs";
const payload = ["pglite.wasm", "initdb.wasm", "pglite.data"].map((file) =>
  read("node_modules/@electric-sql/pglite/dist/" + file).toString("base64"),
);
const sql = [
  "backend/tests/bootstrap.sql",
  "backend/supabase/migrations/20261226000100_foundation.sql",
  "backend/supabase/migrations/20261226000200_import.sql",
  "backend/supabase/migrations/20261226000300_followup.sql",
  "backend/supabase/migrations/20261226000400_management.sql",
  "backend/tests/seed.sql",
].map((file) => read(file, "utf8"));
const result = await build({
  entryPoints: ["frontend/src/main.tsx"],
  outdir: "out",
  write: false,
  minify: true,
  bundle: true,
  platform: "browser",
  external: ["node:*"],
  format: "esm",
  loader: { ".woff2": "dataurl", ".woff": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "embedded-preview",
      setup(build) {
        build.onLoad({ filter: /src\/api\.ts$/ }, () => ({
          resolveDir: process.cwd(),
          contents: `
 import {PGlite} from '@electric-sql/pglite'
 import {makeHandler} from './backend/preview/engine.mjs'
 const session={}
 async function setup(){
 const bytes=i=>Uint8Array.from(atob(window.assets[i]),c=>c.charCodeAt(0))
 const db=new PGlite({
 pgliteWasmModule:await WebAssembly.compile(bytes(0)),
 initdbWasmModule:await WebAssembly.compile(bytes(1)),
 fsBundle:new Blob([bytes(2)])})
 for(const sql of window.seed) await db.exec(sql)
 return makeHandler(db)
 }
 const ready=setup()
 export function operation(name,p){return api("rpc",{name,p})}
 export async function api(action,data={}){
 const run=await ready
 try{return await run(action,data,session)}catch{throw Error('Action unavailable. Check your access or choose another demo account.')}
 }`,
        }));
      },
    },
  ],
});
const get = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text;
writeFileSync(
  process.argv[2] || "dist/Review.html",
  `<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nova Udhari · Offline review</title><style>${get(".css")}</style><body><div id="root">Starting local demo…</div><script>window.sample="${read("samples/Nova_Demo.xlsx").toString("base64")}";window.assets=${JSON.stringify(payload)};window.seed=${JSON.stringify(sql)}</script><script type="module">${get(".js").replaceAll("</script", "<\\/script")}</script></body></html>`,
);
