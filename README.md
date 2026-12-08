# Sedar Dashboard

Responsive Sedar fleet operations mockup built with Next.js, TypeScript, and Tailwind CSS.

## Local development

Use Node.js 22 LTS and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000.

## Checks and production

```sh
npm run lint
npm run typecheck
npm run build
npm start
```

Run the build before starting the production server. No environment variables or external services are required for the mockup.

Open the fleet dashboard, choose a boat, and explore Documents, Crew, Consumables, and Parts. Actions update simulated records stored in your browser; certificate images are stored locally using IndexedDB. English/Filipino and text-size preferences are available. No sign-in or backend services are required.

Run `npm test` for the Playwright workflow checks. If Chromium is unavailable, run `npx playwright install chromium` first.

This is an interactive mockup using a fixed sample date of 7 December 2026. Real authentication, notifications, procurement, and external integrations are deferred.
