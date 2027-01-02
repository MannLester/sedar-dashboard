# Sedar Dashboard

Responsive Sedar fleet operations mockup built with Next.js, TypeScript, and Tailwind CSS.

## Local development

Use Node.js 22 LTS and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000.

Without Supabase configuration, local development automatically opens a read-only demo dashboard at `/` (including when visiting `/login`). This shortcut is disabled in production. To use real accounts, configure the environment variables below.

Configure `.env.local` with `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (a server-side database service-role key), and a random `SESSION_SECRET`. The SQL migration in `supabase/migrations/` creates `demo_accounts`. These values must also be configured in Vercel. Keep them private; none use a `NEXT_PUBLIC_` prefix.

## Checks and production

```sh
npm run lint
npm run typecheck
npm run build
npm start
```

Run the build before starting the production server. Account creation and sign-in require the Supabase database configuration above.

Only the administrator adds accounts, at `/dev`. Sign in at `/login`, then choose a boat and explore Documents, Crew, Inventory, and Maintenance. Email addresses and salted password hashes are stored in a Supabase table; a signed browser cookie keeps you signed in for seven days. This simple demo login does not use Supabase Auth or Clerk. Sign out from the workspace menu or preferences page.

Fleet records are shared across accounts and devices through Supabase. Certificate images use a private Supabase Storage bucket (PNG, JPEG, WebP or GIF, maximum 3 MB). Fleet saves enforce account permissions on the server; open pages refresh every 10 seconds and on focus. English/Filipino and text-size preferences are available.

Run `npm test` for the Playwright workflow checks. Tests load `.env.local`; auth tests create and remove a temporary account in the configured database. Existing fleet tests use signed test sessions without bypassing authentication in the app. If Chromium is unavailable, run `npx playwright install chromium` first.

This is an interactive mockup using a fixed sample date of 7 December 2026. Notifications and purchasing integrations are deferred. Fleet registers, summaries, CSV export, and Help are available.

## Developer permissions

Sign in as the configured developer and open `/dev` to manage registered users. Every tab is Off, View or Edit for each person, and some features inside a tab can have their own setting; otherwise they follow the tab. Off hides the tab, blocks direct links and keeps its records on the server. Boat accounts use the same settings, limited to their own boat. New accounts start with everything off. All tabs and features are listed once in `src/lib/permissions.ts`; accounts saved before this keep the access they had. Changes save to Supabase and reach open dashboards automatically in about one second while the dashboard is visible, and immediately on browser focus. Developer permissions are locked. The migration `20261210010000_user_permissions.sql` adds account roles and permissions; credentials remain in local working documentation.

## Shared fleet setup

Apply `supabase/migrations/20261211000000_shared_fleet.sql`, then run `node --experimental-strip-types scripts/seed-fleet.mjs`. Seeding preserves existing rows. The default shared dataset is `demo`; Playwright starts its own server on port 3001 with `FLEET_DATASET=test` and resets only that dataset. Browser-local records and IndexedDB uploads are not imported. Personal display preferences stay local.

## Operational workspaces and Chief Engineer

Tugboat pages are read-only, including for developers. Open a record to work in Documents, Crew, Inventory, or Maintenance; links retain the vessel and record selection. The Chief Engineer sidebar provides the approved Daily Engine Log, PMS Console, execution/review/sign-off, and history screens. PMS covers two main engines and two generators per vessel. Other equipment retains service logging in the dedicated Maintenance workspace.

Apply `supabase/migrations/20261211010000_engineer.sql`, then run `npx tsx scripts/seed-engineer.ts`. Existing engineering records are preserved; vessel summaries are synchronized to the approved recurring schedule. Engineering fluids are log entries and do not change inventory. The demonstration Chief Engineer PIN is `1234`; verification runs on the server. Signed records are retained in Supabase and engineering evidence uses private Storage. Existing accounts need the new Chief Engineer edit permissions to change records; vessel edit flags no longer authorize writes.

## Shared inventory

Apply `supabase/migrations/20261230000000_shared_inventory.sql` **before** deploying this version. It adds the `inventory_state` and `inventory_log` tables and one save function; it changes no existing table, and is safe to run twice. No seed script is needed: opening stock and the sample suppliers are stored the first time someone opens Inventory. Stock and suppliers are then shared across accounts and devices, open pages refresh every 10 seconds, and every accepted change is kept in `inventory_log`. Until the migration is applied, Inventory shows "Inventory could not be loaded"; other pages keep working.
