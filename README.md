# Nova Udhari V1 · Developer handoff

**For GitHub, Supabase, AWS and the team-phone test, start with [START_HERE.md](START_HERE.md).**

Extract the entire ZIP. Use one checkout with two npm workspaces and a shared lockfile. Run `npm ci` once here, then `npm run dev` to start the demo at http://127.0.0.1:5173. No cloud credentials are needed for the demo.

| Owner | Start here | Responsibilities |
|---|---|---|
| Frontend | [frontend/README.md](frontend/README.md) | React, TypeScript, UI, PWA and client integration |
| Backend | [backend/README.md](backend/README.md) | Supabase, SQL, RLS, invitations, database tests and backups |
| Both | [docs/INTERFACE.md](docs/INTERFACE.md) | API contract and integration checks |

Run `npm run build` for the browser build, `npm test` for database and adapter tests, then `npm run e2e` for the built preview after installing Chromium. Stop the dev server first. Use `npm run preview` to run the built demo. Keep shared tests, samples, docs and evidence in the root. Original V1 verification evidence refers to the pre-split layout.


This build covers the four stages in the approved plan. Read docs/Nova_Udhari_Guide.pdf for a two-page walkthrough and evidence/TEST_REPORT.md for the scope of the checks. It contains two execution paths. The disposable demo is ready for local review. The Supabase path requires an isolated development project or a local Supabase stack. No hosted service is bundled.

## Quick review on Windows, macOS or Linux

Open the separate offline preview in Chrome or Edge. Allow several seconds for PostgreSQL to start. It contains invented data and demo account selection. Reloading the HTML rebuilds its in-memory database.

1. Start as Nisha at Aaroh Electricals. Select Lotus Light House, review INV-1002 and simulate opening a reminder. Try Import → Load sample → Validate and preview → Confirm import. Keep the full-report checkbox clear for this intentionally mixed example.
2. Select Demo accounts (Demo on mobile), then Staff B. Arjun sees Kaveri Hardware and a different list.
3. Select Owner A and Team. Activate or deactivate the invented Staff member. Invites in this mode only add an invented profile. No email leaves the device.
4. Select Admin and enter the displayed six-digit sample code. If it expires, select Admin again. Open Aaroh, switch to Kaveri, then create an invented organisation. The new list starts empty.
5. Use Account to sign out. Demo accounts remains available on the sign-in screen. Password login, real authenticator verification and email delivery require the Supabase path.

Never deploy the demo server or offline HTML. The account selector intentionally allows access to all invented identities. Never enter real data.

## Run from source

Use Node 24 and npm. From the extracted source directory run the following commands with no Supabase environment variables.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173 in the same machine’s browser. The app starts a Vite development server and Node with a loopback-only JSON API and an embedded PostgreSQL database. Stop with Ctrl+C. Restarting resets the database. To regenerate the offline HTML use `npm run standalone`.

## Verify

With the local server stopped and port 5173 free, run the following commands.

```sh
npm run build
npm test
npx playwright install chromium
npm run e2e
```

Playwright starts and stops its own server. Set CHROMIUM_PATH to an existing Chromium executable if the bundled browser is unavailable. For the Edge Function run `deno check --node-modules-dir=manual backend/supabase/functions/invite/index.ts` with Deno installed. See evidence for the actual run and limitations.

## Real local integration run

In addition to the offline review, a separate test harness runs PostgreSQL 17, Supabase Auth 2.200.0, PostgREST 18, the invitation handler in Deno, a local mail catcher and Chromium. On non-root Linux x86-64 with Node 24, curl, tar and xz, run from the extracted directory after npm ci.

```sh
bash tests/live/setup.sh
node tests/live/run.mjs
```

Stop the demo first. Keep loopback ports 5173, 55250, 55432, 55433, 59888 and 59998 free. The setup downloads pinned official release archives and checks both SHA-256 values. The runner generates fresh test-only credentials in memory, applies all four application migrations, creates invented accounts, tests sign-in and organisation access, completes Admin MFA, provisions Staff and opens a locally captured recovery link. It then drills encrypted backup and restore, including the later STOP and deletion manifest. It saves screenshots under evidence and tears down the services. Check for the final ALL LIVE CHECKS PASSED line. No hosted keys are needed. Use this isolated harness only for testing.

## Hosted or CLI Supabase setup

Use a fresh isolated test environment with invented identities only. The test bootstrap and seed SQL simulate Auth for PGlite. Never apply those two files to Supabase.

1. With Docker and the Supabase CLI available, run `supabase start` inside `backend/`. Check all four migrations under backend/supabase/migrations in filename order. For an existing isolated development project, use its migration workflow to apply each pending migration once. Do not reset an existing database.
2. Configure the client in an untracked frontend/.env.local with VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Use the project's public client key only. Set the allowed recovery origin to http://localhost:5173/ and enable TOTP. Public signup stays disabled.
3. Set APP_ORIGIN=http://localhost:5173 in an untracked Edge environment file outside this project. From backend/ start `supabase functions serve invite --env-file /path/to/edge.env`. The runtime supplies server credentials. The invite handler checks origin, user, live role, scoped organisation and Admin assurance. Do not put a privileged key in the client.
4. Create an invented confirmed Auth user through the trusted admin interface. In the trusted SQL editor replace the placeholder with that user’s UUID and run once.

```sql
insert into public.profiles(id,name,role,organisation_id)
values ('<auth-user-uuid>'::uuid,'Demo Admin','admin',null);
```

5. Run `npm run supabase` and open http://localhost:5173. Sign in, enrol an authenticator, create two test organisations and invite Owners and Staff. Inspect local mail using the local Supabase mail viewer. Test recovery links and login. A page reload can require sign-in because sessions are kept in memory.
6. Before any hosted rollout, recheck real Auth, AAL2, signup restrictions, recovery, invitations, access revocation and separate sessions through the deployed API and UI. Compare returned organisation IDs for both accounts and verify the audit events. Keep the preview adapters excluded from deployment. Build with both public environment variables configured and serve only the resulting static client alongside the authorised backend.

## Code map

| Path | Purpose |
|---|---|
| frontend/src/App.tsx and frontend/src/app.css | Responsive workspace, customer detail, account, team and organisation controls |
| frontend/src/api.ts and frontend/src/supabase.ts | Client contract, production Auth, MFA, recovery and data access |
| backend/supabase/migrations | Eleven public tables, session scopes, recovery controls, RLS and application functions |
| backend/supabase/functions/invite | Server-only account provisioning and cleanup |
| frontend/public | Installable manifest, icons and network-only service worker |
| preview, backend/preview and backend/server.mjs | Disposable local integrations and offline build |
| tests and backend/tests | Invented fixtures, PostgreSQL integration tests, SDK simulations and Playwright |
| evidence | Test summary and screenshots |
| ARCHITECTURE_DECISIONS.md | Engineering choices, constraints and trade-offs |

## Database and access

Organisations and profiles define identity. Customers, customer_aliases, mobile_consents and stopped_numbers separate identity, number-specific permission and suppression. Imports, invoices, templates and activities support later workflows. Audit_log records identifiers and action codes. Each public table has RLS. Authenticated users receive scoped reads and restricted functions. Staff see their own profile and organisation work records. Owners manage only their own Staff. Admin requires verified MFA and session-specific selection for tenant records. Direct client writes are denied. No automatic payment confirmation or message sending exists.

## V1 workflows

- Imports and Contacts handle local parsing, remembered mappings, server validation, approvals, mobile-specific consent, permanent STOP and payment review. Generate the example with `node scripts/sample.mjs`.
- Today and Calls share server-computed rankings, credits and message eligibility. The standalone demo only simulates opening. In the connected app only a person presses Send. Use team phones exclusively for development.
- Dashboard shows net overdue and ageing. Owners manage settings, templates and Staff. Admin adds organisation switching, scoped export, customer corrections, deletion and baseline reset.
- README setup is for the source archive. To review without installing tools, use the separate HTML. Create a fresh HTML with `npm run standalone`. To reproduce the walkthrough frames run `node scripts/review.mjs Nova_Udhari_Preview.html` after installing Playwright Chromium.

The demo contains only invented data. Refreshing the downloadable HTML resets changes. The Node preview shares its disposable database between local tabs until restart. Deployment, secure storage, phone testing, user trials and backup operations are covered in docs/OPERATIONS.md and the test report.
