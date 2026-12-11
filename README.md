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

Create an account at `/signup` or sign in at `/login`, then choose a boat and explore Documents, Crew, Inventory, and Maintenance. Email addresses and salted password hashes are stored in a Supabase table; a signed browser cookie keeps you signed in for seven days. This simple demo login does not use Supabase Auth or Clerk. Sign out from the workspace menu or preferences page.

Fleet actions update simulated records stored in your browser; certificate images use IndexedDB. Fleet data remains shared within that browser and is not separated by account. English/Filipino and text-size preferences are available.

Run `npm test` for the Playwright workflow checks. Tests load `.env.local`; auth tests create and remove a temporary account in the configured database. Existing fleet tests use signed test sessions without bypassing authentication in the app. If Chromium is unavailable, run `npx playwright install chromium` first.

This is an interactive mockup using a fixed sample date of 7 December 2026. Notifications, procurement, and fleet backend integrations are deferred.

## Developer permissions

Sign in as the configured developer and open `/dev` to manage registered users. Each sidebar destination and vessel tab has Allow Access and Allow Edits switches. Access off hides the destination and blocks direct links; edits require access. Ordinary accounts start read-only. Changes save to Supabase and reach open dashboards within 30 seconds or on browser focus. Developer permissions are locked. The migration `20261210010000_user_permissions.sql` adds account roles and permissions; credentials remain in local working documentation.
