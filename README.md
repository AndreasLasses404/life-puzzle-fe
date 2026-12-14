# Life Puzzle — web app (life-puzzle-fe)

Life Puzzle (Swedish: _Livspusslet_) is a household organizer for families who share costs. Members of a household can:

- record each month's incomes and expenses and see who should transfer how much to whom, so everyone ends up with the same amount left over;
- share grocery lists that update live while someone is shopping;
- track what is in the fridge, freezer and cupboard, with low-stock and best-before alerts;
- keep a shared weekly schedule.

This repository is the web frontend: a mobile-first single-page app written in TypeScript with React and Vite. The user interface is in Swedish. It talks to the **Life Puzzle API**, a separate .NET service in [life-puzzle](https://github.com/AndreasLasses404/life-puzzle); you need a running instance of it to use the app.

## Tech stack

| Concern          | Choice                                                                    |
| ---------------- | ------------------------------------------------------------------------- |
| Language / build | TypeScript (strict), React 19, Vite                                       |
| UI               | Tailwind CSS v4, Radix UI primitives (shadcn/ui-style components)         |
| Server state     | TanStack Query                                                            |
| API client       | `openapi-fetch`, typed from the API's OpenAPI spec (`openapi-typescript`) |
| Forms            | react-hook-form + Zod                                                     |
| Routing          | React Router                                                              |
| Sign-in          | Firebase Authentication (Google provider)                                 |
| Realtime         | SignalR (`@microsoft/signalr`)                                            |
| Tests            | Vitest + React Testing Library + MSW; Playwright for end-to-end           |
| Hosting          | Any static host; the project is set up for Vercel (`vercel.json`)         |

## Project structure

```
src/
  app/        app shell, providers, routing, auth guard
  features/   one folder per feature: months, entries, settlement, grocery-lists,
              pantry, schedule, members, households, invitations, auth, home
  shared/     cross-feature code: typed API client and generated schema (api/),
              config, domain helpers, realtime hub, UI components, i18n
  test/       test setup, fakes and MSW handlers
e2e/          Playwright specs and the in-memory API mock
openapi/      committed copy of the API's OpenAPI spec
docs/         design specs and implementation plans
```

Components get their data through hooks in their feature; all HTTP goes through the single typed client in `src/shared/api`.

## Getting started

Prerequisites:

- Node.js 24 or later.
- A running Life Puzzle API (its README covers running it locally or with Docker). Its CORS settings must allow `http://localhost:3000`.
- A Firebase project with Google sign-in enabled (see [Firebase setup](#firebase-setup)). It must be the same Firebase project the API validates tokens against.

```bash
npm ci
cp .env.example .env.local   # then fill in real values (see below)
npm run dev                  # http://localhost:3000 (the port is fixed)
```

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

`VITE_*` values are baked into the bundle at build time, so changing them on your host (e.g. Vercel) needs a rebuild and redeploy.

## API types

The API is the source of truth for request and response types; they are never written by hand.

- `npm run api:sync` downloads the spec from `API_SPEC_URL` (default `http://localhost:5212/swagger/v1/swagger.json`) into `openapi/life-puzzle.json`.
- `npm run api:types` regenerates `src/shared/api/schema.d.ts` from it.

Run both after the API contract changes and commit the results.

## Realtime updates

Grocery lists and the pantry update live over SignalR. While any page of a household is open, the app keeps one connection to `${VITE_API_BASE_URL}/hubs/households` (no extra variable). `HouseholdLayout` opens it, and it is reused when you move between pages. The connection joins the household and receives both grocery events (`GroceryList*`, `GroceryItem*`, `GroceryCategor*`) and pantry events (`PantryItemCreated`, `PantryItemUpdated`, `PantryItemDeleted`).

- Each feature registers its own handlers, which apply the events to the TanStack Query cache (`registerGroceryEventHandlers`, `registerPantryEventHandlers`).
- After every (re)connect, the grocery and pantry queries are refetched to catch up on anything missed.
- Whether a pantry item is expiring soon changes with time, without an event, so the pantry is refetched whenever its page (or the Home page's attention card) is opened.

Requirements on the API side:

- Its realtime CORS policy must allow this app's origin (with credentials), like its REST policy.
- One API instance, or a SignalR backplane: subscriptions live in the API process.

The e2e build uses a hub that never pushes anything; live behaviour is covered by component tests with a fake hub (`src/test/fakeHouseholdHub.ts`).

## Firebase setup

1. In the [Firebase console](https://console.firebase.google.com), create a project (or reuse the API's), enable Authentication, then the Google sign-in provider.
2. Register a web app in the project settings and copy its config values (`apiKey`, `authDomain`, `projectId`, `appId`) into `.env.local` (and your host's environment variables).
3. Under Authentication > Settings > Authorized domains, add `localhost` and the domain the app is hosted on.

## End-to-end tests

`npm run e2e` builds the app with `VITE_E2E=true` into `dist-e2e` (never `dist`), serves it with `vite preview` on port 4174 and runs the specs in `e2e/` on a phone (390x844) and a desktop (1280x800) Chromium project. No API or Firebase project is needed: the API (`http://localhost:5212/api/**`) is mocked in memory with `page.route` (`e2e/fixtures/mockApi.ts`). Install the browser once with `npx playwright install chromium`.

`VITE_E2E=true` swaps Firebase sign-in for an always-signed-in test user (`App.tsx`). It is a compile-time constant, so normal builds do not contain the test user. Never set `VITE_E2E` in `.env.example`, on your host or in any deployment build.

## Deployment

The app is a static bundle (`npm run build` → `dist/`). To host it on Vercel:

1. Import the GitHub repository as a Vercel project (framework preset Vite). `vercel.json` rewrites all paths to `index.html`, so client-side routes survive a reload.
2. Set the environment variables above in the Vercel project.
3. Add the app's domain to Firebase Authentication's authorized domains (see [Firebase setup](#firebase-setup)).
4. Add the app's origin to the API's allowed CORS origins (see the API's README).

Other static hosts work the same way, as long as they serve `index.html` for unknown paths.

## Known limitations

- The month list in the sidebar loads the first 100 months (more than 8 years, newest first); paging is not implemented yet.
- The grocery lists in the sidebar load the first 100 lists, newest first; paging is not implemented yet.
