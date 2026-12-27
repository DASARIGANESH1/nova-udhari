# Nova Udhari V1 · Local acceptance report

26 December 2026 · Invented data only · All four stages implemented for review

**53 automated checks passed** across 45 Vitest tests and eight Playwright tests. A separate live local service run and an offline walkthrough also passed. Acceptance remains open for physical devices, team-phone WhatsApp, unassisted usability and hosted operations. Nothing was published to GitHub.

## Stage evidence

| Stage | What ran | Result |
|---|---|---|
| 1 · Access | PostgreSQL 17, Supabase Auth, PostgREST, Deno invitation handler, local SMTP and Chromium | Password recovery and re-login, onboarding, Admin TOTP, role restrictions, inactive-user blocking, organisation switching, profile constraints and two-way isolation across eleven tables passed. |
| 2 · Data | Mobile upload, local SheetJS parsing, matching, preview, transactional import, corrections, duplicate retry, rollback, rejection workbook, consent and STOP | 2,000 rows across 200 invented customer names. 1,995 accepted and five rejected. File selection through confirmed import took 1.421 s on the final local run. |
| 3 · Follow-ups | Today queue, ageing, multiple credits, promise priority, disputes, same-day suppression, undo, calls, consent, STOP and multilingual templates | Browser preview showed English, Hindi and Marathi. No WhatsApp message was sent. Simulated mobile warm reload with 2,000 open bills took 1.639 s at 10 Mbps down, 3 Mbps up and 70 ms latency. This is one measurement, not a guarantee. |
| 4 · Reporting | Dashboard totals, print layout, settings, scoped export, correction, baseline reset, deletion, recovery lock and encrypted restore | Passed locally. The test confirmed print controls hide in print mode. No physical printer or hosted infrastructure was used. |

### Independent checks

The six starter amounts in rupees are 48,250 + 36,200 + 18,800 + 14,650 + 9,250 + 4,600 = 1,31,750. All six are 1–30 days overdue. The owner dashboard matched both figures. Separate SQL tests cover multiple credits, excess credit and excluded balances.

The example spreadsheet deliberately rejects row 682 for an invalid date, 913 for an invalid amount, 1335 for an invalid mobile, 1890 for an empty invoice number and 2001 for a duplicate. The rejection workbook retained source values and reasons. Re-import did not create duplicate bills. With the six starter accounts, the sample adds 200 new customer names.

## Recovery record

At 17:43:08 UTC an encrypted cold backup contained 2,012 bills totalling 439,425,000 paise, eight consent records, one promise and one dispute. This drill used a separate clean batch of 2,000 accepted bills plus the original twelve across two distributors. The initial restore matched the checkpoint. A subsequent STOP and deletion were applied from an encrypted manifest while messaging was locked. Totals matched the expected post-deletion state, and the restored instance passed Auth, MFA, organisation isolation and database function checks.

The final restore completed at 17:43:31 UTC. The timed restore and verification took 20.238 s. Zero expected records were missing after reconciliation. The live import took 784 ms and the database snapshot took 733 ms. The drill did not exercise a paid backup provider or the separate scheduled logical-export script.

## Failures found and corrected

- The initial integration used a preview-only login. The local service harness now exercises the connected application with real Auth and PostgreSQL.
- Returning to an old mobile could reuse historical consent. Number changes now clear consent and the regression checks changing back. Merges retain consent only for the retained number.
- An early layout test found duplicate headings. The integrated page now has one organisation heading.
- A timing fixture used a pre-existing alias and contaminated two later tests. Three checks failed. The benchmark now uses its own empty organisation and all eight browser checks passed on rerun.
- The production build succeeded with a large bundle warning. The offline review also embeds PostgreSQL and the workbook. Allow a few seconds for startup.

## Remaining acceptance work

- Test actual WhatsApp Click-to-Chat and language rendering on team-owned Android phones and current Windows Chrome. The demo never opens an external chat.
- Observe a new Staff user completing 20 follow-ups without assistance. Automated flows cannot establish that result.
- Recheck Auth, mail, deletion of provider identities, access, backup scheduling and a restore on the chosen hosted environment. Before real data, configure paid backups and verify the actual retention and recovery targets.
- The offline review resets on reload. The Node preview resets on server restart. Use the Supabase deployment path for persistent records.

## Captured output

~~~
 Test Files  5 passed (5)
      Tests  45 passed (45)
Local sample file selection through successful import (ms) 1421
Today warm reload, 2000 bills, 10 Mbps/70 ms (ms) 1639
  8 passed (32.7s)
PASS real password login and scoped PostgREST read
PASS 11 tables in both directions, staff scope, owner controls, inactive and reactivated profiles
PASS actual Admin MFA enrollment, pre-verification denial, AAL2 and switching
PASS real local Edge handler and profile provisioning
PASS real browser sign-in, two workspaces and sign-out
PASS Owner sees invited Staff in Team
PASS Admin MFA through browser, old scope cleared
PASS mail captured locally, recovery link, password update and re-login
PASS inactive user blocked in browser
2000 accepted via PostgREST in ms 784 snapshot ms 733
RESTORE PASS 2026-12-26T17:43:31.617Z elapsed ms 20238 verified totals, Auth, MFA, policies, STOP, deletion. Missing expected records: 0
ALL LIVE CHECKS PASSED
PASS standalone preview, multilingual follow-ups, STOP, sample import, dashboard and settings
frames 166
~~~
