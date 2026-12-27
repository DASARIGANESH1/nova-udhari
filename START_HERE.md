# Nova Udhari V1 | Connected practice deployment

Start in the extracted Nova_Udhari folder with package.json. Use Windows PowerShell or a terminal. Replace the UPPERCASE placeholders. Each step has a check. Stop at the first failed check. Keep the current public demo separate. Use invented businesses, bills and names. Only use test identities you control and a consenting team-owned phone. Never upload distributor data here.

## 1. Run the disposable demo

Install Node.js 24 with npm, Git and GitHub CLI. Restart your terminal.

    node -v
    git --version
    gh --version
    npm ci
    npm run build
    npm test
    npx playwright install chromium
    npm run e2e
    npm run dev

Open http://127.0.0.1:5173 and check that Demo accounts appears. Try Import → Load sample → Validate and preview. Expect 1,995 accepted and 5 rejected. Leave the full-list checkbox off. WhatsApp stays closed in this mode. Stop with Ctrl+C. Run these demo tests before configuring connected credentials. If you later add frontend/.env.local, move it outside the project before running disposable demo tests. The link to the MP4 is evidence/Nova_Udhari_Walkthrough.mp4.

## 2. Create a new private GitHub repository

Before pushing, check your GitHub Actions included minutes and set a hard spending stop for excess usage, or disable Actions and run the checks locally. The included workflow runs on pushes and pull requests. Only use an empty extracted folder outside any existing Git repository.

    gh auth login
    gh auth setup-git
    gh auth status
    git init -b main
    git add .
    git status --short

Verify the account. Review the staged filenames. Include both workspaces, lockfile, .github and .env.example. Exclude actual .env files, credentials, personal numbers, databases and customer files. If Git requests your identity, set git config user.name and git config user.email to your GitHub name and verified or GitHub-provided no-reply address. Then run:

    git commit -m "Nova Udhari V1 practice build"
    gh repo create nova-udhari-v1 --private --source=. --remote=origin --push
    gh repo view --web

Check the Private badge and Actions results. If the name exists, choose a fresh repo name. Do not overwrite or force-push an existing project.

## 3. Create an isolated Supabase Free project

Use https://supabase.com/dashboard and a new empty project in a Free organisation. Save its database password in a password manager. Copy the project reference, project URL and publishable key from Connect or API settings. Never paste the database password, privileged key or CLI login token into GitHub, chat or the frontend.

Open Authentication settings. Disable public signup and anonymous sign-ins, keep email/password login enabled, enable TOTP enrolment and verification, and set a 12-character minimum password. The local config.toml does not automatically configure the hosted dashboard. Keep the Data API enabled for public schema tables and RPCs. Do not expose nova_private.

From the extracted root run:

    cd backend
    npx supabase@2 login
    npx supabase@2 link --project-ref YOUR_PROJECT_REF
    npx supabase@2 db push --dry-run

Check the target project and the four migrations ending in foundation, import, followup and management. If correct:

    npx supabase@2 db push
    npx supabase@2 migration list
    cd ..

Check all four versions are on the remote. Never run db reset or load tests/bootstrap.sql or tests/seed.sql on the service. Resolve unexpected migration history before proceeding.

## 4. Create the first Admin

In Supabase Authentication → Users, create a confirmed password user with a team-controlled test email. Copy its user UUID. In the trusted SQL Editor of the same project, replace YOUR_ADMIN_UUID and run once:

    insert into public.profiles (id,name,role,organisation_id)
    values ('YOUR_ADMIN_UUID'::uuid,'Practice Admin','admin',null);

    select id,name,role,organisation_id from public.profiles;

Expect one Admin with a null organisation. Never use a public signup form to assign this role.

## 5. Deploy the connected frontend

Open https://console.aws.amazon.com/amplify/ and confirm the actual pricing plan in your account. Choose only the $0 Basic option with no paid overages. If this is unavailable or asks you to upgrade, stop. No custom domain, extra AWS backend, EC2 or RDS is required. Keep an eye on the AWS account free-plan expiry and usage. A free allowance is not an uptime guarantee.

Create an app from GitHub. Authorise only the new private repository. Map main to your live practice environment. Choose a static single-page app. Override any framework settings that assume a standalone frontend workspace. Use the following build settings.

| Field | Value |
|---|---|
| Root | Repository root (leave subdirectory blank) |
| Node | 24 |
| Install | npm ci --include=dev |
| Build | npm run build:hosted |
| Output | frontend/dist |
| VITE_SUPABASE_URL | https://YOUR_PROJECT_REF.supabase.co |
| VITE_SUPABASE_PUBLISHABLE_KEY | Your project key starting with sb_publishable_ |

If the console only offers one build command with no separate install step, use npm ci --include=dev && npm run build:hosted. Set both public variables before the build and redeploy after any change. The guard checks format, not connectivity. Do not upload the entire ZIP as a static website. Do not publish the Node demo server or offline HTML. Use the assigned HTTPS URL. The site should show sign-in without a demo account selector.

Fallback if AWS Basic is unavailable: Cloudflare Pages Free → Connect to Git → choose the same repo and main, root blank, Node 24, same two public variables, build npm run build:hosted and output frontend/dist. Use the resulting HTTPS origin for every remaining step. Keep only one practice host active.

## 6. Connect authentication and invitations

In Supabase Authentication → URL Configuration, set Site URL to the exact HTTPS origin. Add that same URL ending in / to allowed redirect URLs. Avoid wildcards. In the terminal at the root, replace YOUR_HOST with the full hostname, without a path or trailing slash.

    cd backend
    npx supabase@2 secrets set APP_ORIGIN=https://YOUR_HOST
    npx supabase@2 functions deploy invite
    cd ..

The function validates user tokens, role, organisation, admin verification and exact browser origin. Supabase supplies server-side keys. Use the same origin in the browser. Open the site, sign in as Admin, enrol your authenticator, verify the current code and create Practice A and Practice B. Select Practice A. The session lives in memory, so refreshing can require signing back in. Database records should remain.

Team invitations and password recovery need working email delivery. Supabase's built-in testing mail service restricts recipients and sending rates. For external delivery use a configured SMTP provider. For a free role test without sending email, create two more confirmed test accounts in Auth with distinct passwords. Do not invite the same accounts again. Get the correct organisation UUID using:

    select id,name from public.organisations;

Then substitute the three UUIDs in this one-time SQL for new test users:

    insert into public.profiles (id,name,role,organisation_id) values
    ('OWNER_UUID'::uuid,'Test Owner','owner','ORG_A_UUID'::uuid),
    ('STAFF_UUID'::uuid,'Test Staff','staff','ORG_A_UUID'::uuid);

Sign in separately as Owner and Staff. Confirm Staff has no Dashboard or Settings. Verify Practice B cannot see A's data. This shortcut tests roles only. Test email invitations and recovery separately before relying on them.

## 7. One real team-phone test

1. Use a phone with your primary WhatsApp account signed in and a separate active team-owned Indian WhatsApp number under your control. Do not put the real number in the workbook, repository or chat. The connected test stores it in your isolated project. Only proceed with permission to use it there.
2. In Practice A import samples/One_Test_Bill.csv as an unpaid bill. Use today's report date, leave full list off, verify mapping, preview one accepted bill and confirm. The sample amount is ₹500. Use a separate organisation to try samples/Nova_Demo.xlsx.
3. Under Contacts choose Practice Only. Set its mobile to your alternate 10-digit number and approve the change. Record actual consent for that number, including date and source. Confirm you own the recipient account. Never use the synthetic workbook numbers for live tests.
4. Under Today open Practice Only. Check the destination, text and TEST-001 invoice. Choose Open in WhatsApp and re-enter the confirmed 10 digits. This check helps catch accidental mismatches. It does not verify ownership. Allow a pop-up for your own site if prompted.
5. WhatsApp should show a draft. Check the recipient again, press Send manually and check the alternate phone for receipt. Nova records an opening, not delivery. If cancelled use I did not send. A wrong entry must leave WhatsApp closed.
6. Record a promise. Sign out, reopen and sign in again to verify persistence. Refresh the Owner view to see changes. There is no continuous cross-device sync. Use invented records for STOP tests because STOP is permanent for the number within the organisation.
7. On Android Chrome try Install app or Add to Home screen if offered. Test Hindi and Marathi drafts on a team device and verify the desktop layout in Windows Chrome. The PWA needs connectivity.

## 8. Change the app later

    git switch main
    git pull --ff-only
    git switch -c update-dashboard

Edit and save the relevant frontend files. Then run:

    npm run build
    npm test
    npm run e2e
    git add frontend/src
    git diff --cached --stat
    git commit -m "Update dashboard"
    git push -u origin update-dashboard
    gh pr create --base main --fill

Wait for checks, review and merge on GitHub. The host rebuilds main when automatic deployment is enabled. Verify the deployed commit and sign in again. The workflow checks code, it does not force a merge gate. Avoid direct pushes to main. If needed revert the merge through GitHub. A frontend rollback does not revert database changes.

For database changes create a new migration inside backend, review it and run the dry run and push commands in step 3. Redeploy invite after function changes. Keep database and function releases manual. Apply compatible migrations before frontend changes that require them.

## 9. Before any real distributor

Follow docs/OPERATIONS.md. Configure encrypted daily exports and independent retention for the invented-data project. No scheduler is installed by this ZIP. Verify a restore and reapply later STOP and deletion events. Before real data, arrange managed daily backups, seven-day retention and test the one-working-day recovery target. Verify sign-in, email delivery, revoked access, organisation isolation, real-device timing and 20 unassisted follow-ups with a new Staff tester. Do not sell this practice deployment as a production service.

References: https://cli.github.com/manual/gh_repo_create • https://supabase.com/docs/reference/cli/introduction • https://supabase.com/docs/guides/functions/secrets • https://aws.amazon.com/amplify/pricing/ • https://faq.whatsapp.com/5913398998672934
