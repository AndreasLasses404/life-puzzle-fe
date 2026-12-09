# Livspusslet (life-puzzle-fe)

Swedish household-budget web app: a Vite + React + TypeScript SPA that talks to the Life Puzzle .NET API. Design: `docs/superpowers/specs/2026-12-03-life-puzzle-frontend-design.md`.

## Setup

```bash
npm ci
cp .env.example .env.local   # then fill in real values
npm run dev                  # http://localhost:3000 (port is fixed)
```

Requires Node 24+. The API must allow the origin `http://localhost:3000` in its CORS config.

## Scripts

| Script                            | Purpose                                      |
| --------------------------------- | -------------------------------------------- |
| `npm run dev`                     | Dev server on port 3000 (strict)             |
| `npm run build`                   | Typecheck and production build               |
| `npm run preview`                 | Serve the build on port 3000                 |
| `npm run typecheck`               | `tsc -b --noEmit`                            |
| `npm run lint` / `npm run format` | ESLint / Prettier                            |
| `npm test` / `npm run test:watch` | Vitest                                       |
| `npm run e2e`                     | Playwright e2e (phone + desktop, mocked API) |
| `npm run api:sync` / `api:types`  | Fetch OpenAPI spec / generate types          |

## Environment variables

All configuration comes from `VITE_*` variables, validated at startup in `src/shared/config/env.ts`. Tests load the dummy values from `.env.example`.

| Variable                    | Description                                |
| --------------------------- | ------------------------------------------ |
| `VITE_API_BASE_URL`         | API base URL, e.g. `http://localhost:5212` |
| `VITE_FIREBASE_API_KEY`     | Firebase web API key                       |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase auth domain                       |
| `VITE_FIREBASE_PROJECT_ID`  | Firebase project id                        |
| `VITE_FIREBASE_APP_ID`      | Firebase web app id                        |

`VITE_*` values are baked into the bundle at build time, so changing them in Vercel needs a redeploy.

`npm run api:sync` fetches the OpenAPI spec from `API_SPEC_URL` (default `http://localhost:5212/swagger/v1/swagger.json`) into `openapi/life-puzzle.json`; `npm run api:types` then regenerates `src/shared/api/schema.d.ts`.

## Realtime updates

Grocery lists (Inköpslista) and the pantry (Skafferi) update live over SignalR. The app opens a single connection to `${VITE_API_BASE_URL}/hubs/households` (no extra variable) per household, from `HouseholdLayout`, so it is live while any page of the household is open (Home included) and is reused when you move between pages. The connection joins the household and carries both the grocery events (`GroceryList*`, `GroceryItem*`) and the pantry events (`PantryItemCreated`, `PantryItemUpdated`, `PantryItemDeleted`). Each section registers its own handlers that apply the events to the query cache (`registerGroceryEventHandlers`, `registerPantryEventHandlers`); after every (re)connect the grocery and pantry queries are refetched to catch up. Expiry status changes with time without any event, so the pantry refetches whenever its page (or Home's attention card) is opened. Requirements on the API side:

- The backend with the household hub (`life-puzzle` branch `feature/pantry`, which includes `feature/grocery-lists`).
- Its realtime CORS policy must allow this app's origin (with credentials), like the REST policy.
- One API instance (or a SignalR backplane): subscriptions live in the API process.

The e2e build uses a hub that never pushes anything; live behaviour is covered by the component tests with a fake hub (`src/test/fakeHouseholdHub.ts`).

## Firebase setup

1. In the Firebase console, enable Authentication, then the Google sign-in provider.
2. Register a web app in the project settings and copy its config values (`apiKey`, `authDomain`, `projectId`, `appId`) into `.env.local` (and the Vercel env vars).
3. Under Authentication > Settings > Authorized domains, add `localhost` and the Vercel domain.

## End-to-end tests

`npm run e2e` builds the app with `VITE_E2E=true` into `dist-e2e` (never `dist`), serves it with `vite preview` on port 4174 and runs the specs in `e2e/` on a phone (390x844) and a desktop (1280x800) Chromium project. The API (`http://localhost:5212/api/**`) is mocked in-memory with `page.route` (`e2e/fixtures/mockApi.ts`). Install the browser once with `npx playwright install chromium`.

`VITE_E2E=true` swaps Firebase auth for an always-signed-in test provider (`App.tsx`). It is a compile-time constant, so normal builds do not contain the provider. Never set `VITE_E2E` in `.env.example`, Vercel or any deployment build.

## Known limitations

- The month list in the sidebar loads the first 100 months (more than 8 years, newest first). The spec's "Visa fler" paging is deferred.
- The grocery lists in the sidebar load the first 100 lists, newest first; paging is deferred likewise.

## Owner tasks (outside this repo)

- Create the Vercel project from the GitHub repo (framework preset Vite; `vercel.json` rewrites all paths to `index.html`) and enter the env vars above.
- Add the Vercel domain to Firebase Authentication authorized domains (see Firebase setup).
- Add the Vercel domain to the API's `Cors__AllowedOrigins__N` setting.
