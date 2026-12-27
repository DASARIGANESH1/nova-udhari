# Nova Udhari | V1 implementation plan

26 December 2026 · Prepared for Ganesh Dasari · Planning only

**First milestone** — Show two invented distributors using the same application. Each team can sign in and see only its own records. An internal Admin must complete two-step sign-in and select one distributor before working with its data.

## What the review settled

Sudarshan’s brief (04, pp. 1–2) controls the fixed rules. The design review (03, pp. 7–8) approves Stage 1, corrects six design choices and answers twelve questions. Use the original workflow (01, pp. 1–7) where consistent. Ganesh’s proposal (02, pp. 1–11) supplies the starting schema, screen sketches and test strategy. The master prompt defines staged delivery.

The product supports a distributor’s existing accounts. Staff import unpaid bills, work through Today, open one reminder in WhatsApp and record the outcome. Owners review collections. V1 excludes payment collection, accounting integrations, bill scans, AI and automated messaging.

### Seven rules for every release

1. Require consent for the current number before generating, previewing, copying or opening a reminder.
2. A permanent STOP applies to that number across all names within the distributor. Keep it through edits, imports, merges, customer deletion and recovery.
3. A person presses Send in WhatsApp every time. Use Click-to-Chat only.
4. Isolate distributors in the database and in every server operation.
5. Only explicit verification can confirm payment. Preserve history.
6. Use invented data throughout development. Test messages go only to team phones.
7. Keep passwords and secret keys out of source, browser storage and client bundles. Keep privileged credentials on the server.

## Six changes to the proposed design

| Review item | Decision | Acceptance example |
|---|---|---|
| 1 · STOP | Store a unique organisation and normalised mobile pair in stopped_numbers. | A second customer with the same number cannot receive a reminder. |
| 2 · Mobile | Bind mobile_consents to customer, organisation and number with date and source. Import may fill a blank. Require approval to replace a number and clear consent on change. | An approved replacement stays blocked pending fresh consent. |
| 3 · Names | Match customer_aliases before creating a customer. Retain former names after approved merges. | Reimporting a former name finds the merged record. |
| 4 · Import | Parse XLSX, XLS or CSV locally with SheetJS. Limit files to 5 MB. Send mapped rows only. Validate payload and values server-side, then save accepted rows in one transaction. | A failed transaction changes neither invoices nor baseline. |
| 5 · Rejections | Return row numbers and reason codes. Reconstruct full rejected rows on the device. | Staff can correct the download while logs contain no raw row values. |
| 6 · Baseline | Set the comparison baseline on first successful import. Allow only an MFA-verified Admin to reset it, with an audit entry. | A mistaken first report can be corrected and traced. |

## Decision register for the twelve answers

| ID | Product behaviour |
|---|---|
| Q01 | Require explicit confirmation that the file is the full unpaid list. Partial reports never change absent bills. |
| Q02 | Protect each identifiable rejected bill. If any rejected row cannot be matched to a bill identity, skip all missing-bill changes for that report. |
| Q03 | Opened suppresses another reminder that India day. “I did not send” reverses that opening’s effect. Promised, Paid as reported, Disputed or Called resets the unanswered count. Never record Sent. |
| Q04 | Apply credits in calculations only, oldest overdue undisputed bill first. Use the same net amounts for reminders, totals and ageing. Show credits separately. |
| Q05 | Keep disputes when amounts change. On safe absence, move to To verify and preserve the dispute note. |
| Q06 · Revised by 04 | A reported bill present again reopens with history. Safe absence means To verify. Only a person can confirm payment. |
| Q07 | Require approval for merges. Block invoice collisions. STOP wins and consent applies only to the retained number for which it was recorded. |
| Q08 | Owners inherit Staff actions and manage their own Staff, templates and settings. Staff cannot access Dashboard or Settings. Admin actions require a verified scope and audit entry. |
| Q09 | Enforce a database constraint. Global Admin has no organisation. Every Staff and Owner profile belongs to exactly one. |
| Q10 | Use encrypted daily exports for invented data and paid daily backups before real data. Retain seven days. Target at most 24 hours of loss and recovery within one working day. Reapply subsequent STOPs and deletions before reopening access. |
| Q11 | Add call_overdue_days and call_open_count to organisations, promised_paise to activities, and audit_log with IDs, actions and times only. |
| Q12 | Require report date, reject older reports and serialise imports per organisation. Verify per bill or explicitly confirm reviewed selections together. |

**Example** — A staff member records a reported payment on Monday. Tuesday’s partial report omits the invoice, so the status stays unchanged. A clean full report on Wednesday also omits it, so it moves to To verify. The reviewer can keep it open or confirm payment. Only the latter increases confirmed collections.

## Stage 1 build sequence and preview

1. Initialise local Git history with secret exclusions. Record decisions in ARCHITECTURE_DECISIONS.md with problem, options, choice, reason, security impact and trade-offs. Set up React, TypeScript, Vite, Tailwind and an installable mobile shell.
2. Create Supabase PostgreSQL migrations for organisations, profiles, customers, customer_aliases, mobile_consents, stopped_numbers, imports, invoices, templates, activities and audit_log. Use organisation-matched foreign keys, integer paise, date-only invoice fields and UTC events. Preserve invoice numbers as text. Enforce uniqueness by organisation, customer, number and invoice date.
3. Enable row-level security on all tables. Derive access from the active authenticated profile. Deny anonymous data access and unrestricted writes. Use scoped database functions for transactions and server-only Edge Functions for privileged actions. Clean up incomplete user provisioning.
4. Build sign-in, password recovery, inactive-user handling, Admin MFA, organisation creation and switching. Clear prior organisation data on switch. Show the current organisation and role on every authenticated screen.
5. Seed two invented organisations with distinct Staff, Owner and Admin accounts. Run Vitest, SQL, API and Playwright tests. Record results and any unavailable checks separately.

| Preview step | Required evidence |
|---|---|
| Sign in as Staff A, then Staff B | Each sees its own sample record. Neither sees the other’s records through the UI, REST or RPC. |
| Compare Staff and Owner | Staff cannot access owner actions. Owner can manage only their own Staff. |
| Exercise sign-in controls | Password recovery works. Inactive users lose access. Admin operations require verified MFA. |
| Switch Admin from A to B | The selected organisation changes, previous data clears and activity is audited. |
| Check database integrity | All tenant tables enforce isolation. Invalid organisation references, unauthorised writes and client-supplied role changes fail. |
| Review the build | Show the 360 px preview, local setup commands, schema, test report, known limitations and source tree. |

**Exit condition** — Demonstrate the working foundation and pass every security check. Any failed or unrun required check keeps Stage 1 open. Wait for Ganesh to say “Proceed to Stage 2”.

## Later milestones

| Stage | Working demonstration | Acceptance checks |
|---|---|---|
| 2 · Import and contacts | Map columns, preview, confirm, download rejections, reimport, review missing bills and approve contact changes. | 200 invented customers and 2,000 bills. Import under 30 seconds. No duplicates. Verify rollback, stale reports, credits, consent, STOP and merge collisions. |
| 3 · Follow-ups | Today → Customer → manual WhatsApp → outcome → same list position. Include Call list and history. | Broken promises first, then oldest overdue, then net amount. Exclude non-positive dues. Test English, Hindi and Marathi on team phones. At most two in-app taps between customers. Today under two seconds on 4G with 2,000 open bills. |
| 4 · Owner and Admin | Dashboard, ageing, promises, disputes, weekly printout, settings, audit, export, correction, deletion and isolated restore. | Compare totals by hand. Verify STOP and deletion replay. Observe a new Staff user complete 20 follow-ups unassisted. Supply restore evidence and recorded demonstration. |

Run the Stage 1 checks again at each milestone. Commit locally each working day. Report data or security mistakes immediately and add regression tests.

## Preview and GitHub handoff

Show the working preview and test evidence before publishing. Confirm the private repository destination with Ganesh. Push the reviewed source, lockfile, migrations, policies, functions, tests, invented fixtures and setup documentation together. Exclude credentials, local environment files, customer files and build caches. Verify the remote commit matches the reviewed version. A push publishes source code only. Hosting and production data are separate decisions.

Final handoff includes the decision log, security and recovery guides, two-page user guide, stage evidence, recorded demo, restore report and acceptance results.
