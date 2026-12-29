# Verification

## Completed

- Calculation tests pass (5 cases): job-specific cost totals, budget overruns, estimated profit, zero-price handling, and negative profit percentage.
- The hosted app passed ESLint, TypeScript, and an optimized Next.js production build.
- In isolated browser profiles, exported a JSON backup, restored it into a fresh workspace, reloaded the page, and verified the 6 jobs and 13 cost entries were restored. The Reports page reflected the restored job and cost totals.
- All-jobs PDF generation keeps one job on one page in a single PDF, including a 30-cost job in a 4-job sample. Reports totals and category breakdowns consistently exclude archived jobs.
- Rechecked the all-jobs PDF export with four sample jobs: it downloaded one PDF containing all four jobs across exactly four pages. The prototype and served export scripts are byte-for-byte identical.
- Expanded `npm test` to cover receipt exports as well as calculations (9 tests pass): all-job and single-job PDFs, one PDF page per job, JobTrack branding, all-job CSV fields and escaping, and empty-workspace handling.
- Rechecked the app after the Reports fix: calculation tests (5/5), ESLint, TypeScript, and optimized production build pass. The preview returned HTTP 200 for the calculator HTML, app script, and export script; measured requests were 241 ms, 7 ms, and 3 ms respectively on this local run.
- Added visible keyboard focus indicators and made the mobile navigation announce its expanded state, close with Escape, and restore focus to its toggle. These changes were reviewed in source; live keyboard and narrow-screen interaction still need a browser session.
- Added archive and restore, owner/worker sign-in paths, assigned-job access, cost/hour review, and owner-only financial data paths.
- Added 24 pgTAP checks in `supabase/tests/database/team_access.test.sql` for owner/worker permissions, assigned jobs, private financial data, submission review, and business isolation.

## Still needs hosted integration verification

The browser preview could not open the local `file:` URL because the browser URL policy blocks that protocol. A live Supabase project is also not configured. After setup, verify sign-up and invite emails, owner/worker permissions, job CRUD, assignments, cost/hour review, and data isolation using separate owner and worker accounts.

Run the database policy checks with `supabase test db` after installing the Supabase CLI and starting the local Supabase stack (`supabase start`). This environment has no local PostgreSQL/Supabase CLI, and its Docker daemon is not ready, so the pgTAP suite could not be executed here. Supabase's supported local database test workflow is documented [here](https://supabase.com/docs/guides/local-development/testing/overview).

## Release boundary

The source is ready for a Supabase-backed development run, but the migration and server flows have not been run against a real Supabase project. Configure development credentials and verify RLS before inviting a real crew or deploying to production.

## Local browser walkthrough

- Completed an isolated browser CRUD walkthrough: create a job with multiple costs, edit cost and job fields, change status, search and filter jobs, archive and restore, and confirm Reports totals update. Profit and loss previews changed live and used green/red colors as intended.
- At 390px, reviewed Home, Jobs, Reports, and the entry form. The Jobs page fits its filters and receipt actions, the Reports cards stack in one column, and the job entry dialog scrolls vertically without horizontal clipping. Added small-screen main-column sizing and a scrollable navigation drawer to handle the mobile layout.
- Keyboard verification: visible focus styling works, Enter activates the focused “See all jobs” control, Tab and Shift+Tab remain inside the entry dialog, Escape closes it, and focus returns to the opener.
- Verified the mobile navigation drawer scrolls to Settings at 390px. The Settings page loads with data backup, currency, and workspace controls, and remains in a single-column layout.
- Hosted sign-in/team access checks are blocked because `.env.local`/`.env` and Supabase URL/key values are not configured. Use a Supabase project and separate owner/worker accounts to verify sign-in, invites, assignments, and RLS behavior.
