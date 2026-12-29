# JobCosting2 Product Plan

## Product intent

Help solo contractors, small businesses, and workers keep job costs simple: know what the job pays, what has been spent, and what may be left over.

## Experience direction

- Use a practical workshop palette with warm neutral backgrounds, deep teal controls, and amber highlights.
- Prefer familiar phrases such as “Job price,” “Costs so far,” and “Estimated profit.” Explain that estimated profit is before overhead and tax.
- Keep the main actions visible: add a job and add a cost. Make controls easy to tap on a phone.
- Show only the few numbers needed to decide what to do next; keep detailed costs inside each job.

## Initial audience and assumptions

- Solo contractors, small business owners, and workers who need to track job spending while balancing office and site work.
- One owner account with invited workers in the shared-team release.
- Workers use their own sign-ins and see only the jobs assigned to them.
- A public calculator that works without an account and saves in the current browser; shared team tracking is available after owner/worker sign-in.
- Currency is selected by the user. Initial sample data uses USD and is clearly editable.

## MVP scope

1. Overview: total active jobs, planned value, recorded costs, projected margin, and jobs needing attention.
2. Jobs: create, view, edit, search, filter by status, and archive jobs. Each job has a customer, dates, budget, quoted price, and status.
3. Cost entries: record labor, materials, subcontractors, equipment, and other costs against a job; edit and remove entries.
4. Job detail: compare cost limit with costs so far and show estimated profit to the owner.
5. Worker tools: see assigned jobs, log hours, and submit costs for owner review.
6. Data safety: shared hosted storage, owner export, and restore procedure.

## Product rules

- Actual cost is the sum of a job's cost entries.
- Remaining budget is budget minus actual cost; negative means over budget.
- Estimated profit is job price minus recorded job costs. It does not include overhead or tax. Margin percentage is unavailable when the job price is zero.
- Only active jobs count toward the active overview metrics. Completed and archived jobs remain available in the job list.
- Workers cannot see job prices, cost limits, private worker rates, business-wide reports, or estimated profit.
- Dates are entered and displayed in the user's local timezone.

## Delivery stages

| Stage | Status | Outcome / exit criteria |
|---|---|---|
| 1. Product definition | Complete | Contractor/worker audience, owner/worker roles, and key job-cost rules recorded |
| 2. UX and architecture | Complete | Team screens and Supabase tenant/RLS model documented |
| 3. MVP implementation | In progress | Public calculator, Next.js team routes, owner/worker actions, and the initial database migration are in place |
| 4. Local verification | Passed | Calculation tests, ESLint, TypeScript, and production build pass |
| 5. Hosted verification | Waiting on setup | Apply the migration and verify RLS and email flows against a Supabase project |
| 6. Release readiness | In progress | Inspect desktop/mobile UI and select the production hosting project before release |

## Risks and decisions to revisit

- Public calculator data is local to one browser; use the hosted team app for shared work across users and devices.
- Customer contact management, tax, invoices, payroll, time clocks, and accounting integrations are out of MVP scope until requirements are confirmed.
- Confirm currency, tax handling, cost category needs, and whether labor rates should be stored per person or entered per cost line.

## Release checklist

- [ ] Walk through create/edit/complete job and add/edit/remove costs.
- [x] Check calculations for job-specific costs, zero price, and over-budget jobs.
- [x] Export a backup and restore it in a fresh browser profile.
- [ ] Review keyboard use, responsive layout, and accessible labels.
- [ ] Choose and configure hosting, authentication, and shared database if the app will be used across devices or by a team.
