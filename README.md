# JobTrack

JobTrack is a simple job and cost tracker for solo contractors, small businesses, and crews. The public homepage opens a free sample job cost calculator that works without signing in and saves in the current browser. Add a new job or choose an existing one in the same entry form, with profit/loss updating as costs are typed. Owners can create an account for shared job tracking; workers see jobs assigned to them and submit hours and costs without seeing private hourly rates or estimated profit.

## Run the app

Requirements: Node.js 20.9 or newer and an owned Supabase project.

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL, publishable key, and server-only service-role key.
3. Apply [the team schema](supabase/migrations/202612110001_team_schema.sql) to the Supabase project.
4. Add `http://localhost:3000/auth/callback` to Supabase Auth's allowed redirect URLs and configure email confirmation and invite delivery.
5. Run `npm run dev` and open `http://localhost:3000` to use the calculator before signing in. Choose **Create account** to set up shared team tracking.

Never put `SUPABASE_SERVICE_ROLE_KEY` in browser code or commit `.env.local`. The service key is used only by server actions to create the first business and invite workers.

## Check the app

- `npm test` checks cost and profit calculations.
- `npm run lint` checks project style rules.
- `npx tsc --noEmit` checks TypeScript.
- `npm run build` creates a production build.

## Prototype

The public calculator is served from [public/calculator/index.html](public/calculator/index.html); its editable source remains in [prototype/index.html](prototype/index.html). Calculator data stays in that browser and is not connected to shared accounts. The hosted team app uses the Next.js routes under `src/app` and the access rules in Supabase.

See [ARCHITECTURE.md](ARCHITECTURE.md) for roles and data boundaries, [PRODUCT_PLAN.md](PRODUCT_PLAN.md) for scope, and [VERIFICATION.md](VERIFICATION.md) for checks and release gaps.
