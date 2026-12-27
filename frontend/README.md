# Frontend developer

Own the React screens, TypeScript client, CSS, fonts, PWA and public assets here. Keep the complete checkout. Run `npm ci` once at the repository root with Node 24. Then run the following commands from this directory.

| Command | Purpose |
|---|---|
| `npm run dev` | Local demo with invented accounts and live UI updates at http://127.0.0.1:5173 |
| `npm run typecheck` | Check TypeScript |
| `npm run build` | Compile to frontend/dist |
| `npm run supabase` | Use the connected backend at the configured project URL |

For the demo, leave both variables unset. For connected development, copy .env.example to .env.local here and enter only the project URL and publishable key. Restart after editing. Never put privileged keys in this folder.

Start in src/App.tsx for navigation. Imports.tsx and Contacts.tsx handle files and consent, Followup.tsx handles reminders and Management.tsx handles owner and admin screens. Coordinate changes to src/api.ts, src/workspace.ts and src/supabase.ts with the backend developer. Run browser tests from the root. The root README covers integration and setup.
