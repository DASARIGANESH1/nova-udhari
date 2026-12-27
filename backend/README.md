# Backend developer

Own PostgreSQL migrations, RLS, SQL functions, the invite Edge Function, data tests and recovery tooling. Keep the complete checkout. Run `npm ci` once at the root with Node 24. From this directory run `npm test` for database tests or `npm run dev` for the shared loopback app. Only one developer server should run per checkout.

## Connected backend

Run Supabase CLI commands from this directory. Follow the root README to configure a local stack or isolated test project, set the allowed origin, create the first Admin and serve the invite function. Keep service credentials outside source control. Apply migrations in order. Add new migrations for future schema changes.

- supabase/migrations contains the database and application logic.
- supabase/functions/invite provisions users.
- tests contains database tests and disposable SQL fixtures. Do not load the Auth mock or seed into a real project.
- server.mjs and preview/engine.mjs provide the disposable demo. The connected app uses Supabase directly.
- scripts contains backup and reconciliation tools. See ../docs/OPERATIONS.md.

Run live integration tests from the repository root. Agree SQL function inputs and outputs with the frontend developer before changing the interfaces. Share only the development project's public URL and publishable key.
