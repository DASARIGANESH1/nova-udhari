# Engineering decisions · Stage 1

The approved plan records the product decisions and the precedence of brief 04 over review 03. This register covers implementation choices.

|ID and problem|Options|Decision and reason|Security impact and trade-off|
|---|---|---|---|
|01 · Preview without a hosted project|Hosted sandbox, local Docker, embedded PostgreSQL|Use PGlite in a loopback Node process for disposable invented fixtures. Run the same migration with a test Auth schema.|Allows real policy and transaction tests without external credentials. Local account selection and visible test codes are simulations. Supabase Auth, PostgREST and Edge deployment still require separate verification.|
|02 · Organisation isolation|Client filtering, database policies|Use database profiles, RLS, scoped functions and composite references. Choose Admin scope per authenticated session.|Recheck active status and Admin assurance on protected operations. Extra database queries avoid relying on client roles.|
|03 · Staff accounts|Open signup, privileged provisioning|Create identities server-side and bind profile creation to inviter, role and organisation.|Service key stays server-side. Auth and database are separate systems, so failed provisioning requires cleanup.|
|04 · Contacts and money|Customer flags, number-specific records. Floating point, integer paise.|Separate STOP and consent. Preserve historical names. Store paise and invoice dates exactly.|More joins prevent a name change bypassing STOP. Missing bills can only enter review, never automatic paid confirmation.|
|05 · Device caching|Offline customer cache, network-only data|Installable shell with no stored customer data. Keep sessions in memory in Supabase mode.|Reduces stale tenant data on shared devices. Reload can require sign-in.|

## 06 · Local service verification

The first preview simulated Auth and database claims. Its checks alone could not establish whether real tokens, API responses and email links worked together. With no Docker daemon available, the integration runner starts the official Auth and PostgREST executables against a disposable PostgreSQL instance. It runs the same invitation handler with Deno and intercepts mail locally. This permits repeatable sign-in, MFA, recovery and API tests without external data. The test setup targets Linux x86-64. Hosted gateway settings and external email delivery remain environment-specific.

## 07 · Imports and reconciliation

Uploading raw workbooks would make rejection downloads easy but would retain unnecessary private data. SheetJS parses locally instead. A PostgreSQL transaction locks the distributor, validates mapped rows, checks the report date and fingerprint, and upserts the unique bill key. The client retains rejected values only for the current review. An exact retry returns the original counts. A different report on the same date needs confirmation. Only a confirmed full report with identifiable rejections can put missing bills into review. Partial reports and unsafe rejections skip reconciliation. Verification is explicit, including after a reported payment. Changing a number clears consent, even when changing back. A STOP survives aliases and deletion of the underlying customer.

## 08 · Balances and reminders

Mutating invoices to apply credits would break reconciliation. The database instead orders eligible bills by due date, number and ID. Each bill receives the portion of the customer's credit pool remaining after older bills. Its displayed net is between zero and the original pending value. Residual credit is separate. Ageing, messages and dashboard use this allocation and India dates. Client screens consume a scoped snapshot to avoid the API row limit truncating balances. This prioritises consistency at 2,000 bills. Larger deployments should measure snapshot size and page detailed histories.

The server checks the latest consent, number, STOP and bill status for preview, copy and opening. Returning to the app cannot prove delivery. Only Opened and a separate optional undo event are stored. The review HTML never launches external chats.

## 09 · Reporting and recovery

Owners can manage their own Staff, settings and templates. Admin functions require the selected organisation and MFA. Scoped exports are downloaded as JSON and must be treated as sensitive. Deletions keep minimal recovery records in a private schema. The application removes organisation profiles and tenant data. Supabase Auth identities are separately administered. Backup verification uses a disposable PostgreSQL cluster and independently encrypted later events. Real deployments need off-host scheduling, access controls and restore testing before onboarding.
