# Frontend and backend handoff

Start with frontend/src/api.ts for account actions and frontend/src/workspace.ts for screen data. The local Node adapter accepts POST /api/<action> and POST /api/rpc. The connected client in frontend/src/supabase.ts uses Supabase Auth, PostgREST and the invite function. Keep both paths aligned.

| Data or action | Database entry point |
|---|---|
| Workspace data and queue | nova_snapshot, nova_today |
| Import preview and confirmation | nova_import |
| Contact changes, consent, STOP, verification and merges | nova_contact |
| Reminders, outcomes and undo | nova_followup |
| Settings, corrections, deletions and export | nova_manage |
| Organisation scope | list_organisations, create_organisation, switch_organisation |
| Team | set_staff_active, provision_profile and the invite Edge Function |

Mutation payloads for the nova_* actions include org and are passed in the p parameter. The server verifies the authenticated actor and selected organisation. Amounts are integer paise. Invoice dates are date-only, event timestamps use UTC and business dates use India time.

For a contract change, agree on request fields and result shape, add a new migration and database regression test, update the connected and demo clients, then run the root test suite and affected browser flows. Use invented data only.
