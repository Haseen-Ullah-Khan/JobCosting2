# JobTrack team architecture

## Decision

Offer a no-account calculator at the homepage, alongside a hosted web app with shared team data:

- **Web app:** Next.js App Router and TypeScript.
- **Public calculator:** static browser app under `public/calculator`; calculator data is stored locally in the browser and does not require Supabase.
- **Login and database:** Supabase Auth and PostgreSQL.
- **Session handling:** cookie based server sessions using Supabase's current SSR integration and PKCE flow.
- **Data isolation:** PostgreSQL Row Level Security (RLS) on every business-owned table. Keep service-role credentials on the server only.
- **Hosting direction:** Vercel is the proposed target because it runs the Next.js app directly. No cloud project or paid service has been provisioned.

Supabase documents cookie-based sessions for SSR apps and recommends using its SSR package for Next.js; that package is currently beta, so dependency versions should be pinned and auth flows retested when upgrading. Next.js recommends an established auth library and keeping authentication, session checks, and authorization as separate checks. [Supabase SSR guide](https://supabase.com/docs/guides/auth/server-side), [Next.js authentication guide](https://nextjs.org/docs/app/guides/authentication).

## People and permissions

| Action | Owner | Worker |
|---|---:|---:|
| View and manage all jobs | Yes | Only jobs assigned to them |
| View job price, cost limit, profit, and reports | Yes | No |
| Assign workers and manage business members | Yes | No |
| Add job costs | Any job | Assigned jobs only |
| Edit or remove a cost | Any cost | Own unreviewed costs only |
| Log work hours | Any job | Assigned jobs only |
| Review submitted costs and hours | Yes | No |
| Archive or restore jobs | Yes | No |

The worker screen should show the job name, customer, work notes, finish date, and clear **Add hours** / **Add a cost** actions. The owner controls hourly cost rates; workers never see those rates or job profit. Owners invite workers by email. Self-service public business sign-up is not enabled in the first team release. One login belongs to one business in this initial release; a business switcher can be added if a worker needs to join multiple companies.

## Data model

- `businesses`: one contractor or company account.
- `business_memberships`: a user's owner or worker role in a business.
- `jobs`: shared job details, status, dates, and customer name.
- `job_financials`: quoted price and planned cost limit, readable by owners only.
- `job_assignments`: which workers may access each job.
- `job_costs`: receipts and other direct costs, attributed to the user who submitted them.
- `time_entries`: hours and notes submitted by workers, with a review state.
- `worker_rates`: private owner-managed hourly cost rates used to calculate labor costs.

The client must never receive a database service-role key. Server handlers verify the signed-in user's membership and role. RLS repeats those checks in the database so direct API requests cannot reveal another business's records or an assigned worker's financial data.

## Rollout path

1. Provision a development Supabase project and configure local environment variables.
2. Apply schema, indexes, and RLS policies; test owner, assigned worker, unassigned worker, and cross-business access.
3. Add server-side signup/onboarding, login, logout, worker invitations, and role-aware page guards.
4. Migrate the current job/cost UI to server-backed data; add assignments, worker hours, review, and owner-only financial summaries.
5. Run end-to-end checks against a disposable test project, then deploy a protected preview.
6. Confirm the first owner and worker flows on desktop and mobile before production promotion.

## Configuration needed for a live release

The app can be built without credentials, but shared login and hosted data cannot be exercised until a Supabase project and its URL/keys are supplied through local environment variables. Production promotion also needs the chosen Vercel project and its environment configuration. Do not put service-role keys in browser code or commit `.env.local`.
