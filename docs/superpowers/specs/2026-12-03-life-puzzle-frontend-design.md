# Life Puzzle Frontend — Design

Date: 2026-12-03
Status: Awaiting owner approval
Backend: `life-puzzle` (local `C:\Users\dewen\projects\life-puzzle`), .NET 10 minimal API, documented in its README and in `docs/superpowers/specs/2026-12-02-*-design.md`.
Repo: `https://github.com/AndreasLasses404/life-puzzle-fe` (this folder; not yet a git repository).

## Intent

The owner and the people in their household (first their wife) record each month's incomes, expenses and food budget, and see the settlement: how much each person transfers to whom so that everyone has the same amount left over. The API already does all the calculating. This frontend is how they use it, both on the phone (quick entry while out) and at the computer (sitting down at the start of the month).

The app will grow: shared grocery lists with live updates over SignalR and other features come later. This first version doesn't build them, but its structure must leave room for them.

## Goals

1. Sign in with Google (Firebase). After sign-in, pending invitations are accepted without the user seeing it.
2. A month screen that works well on a phone and on a computer: expenses, incomes, settlement, food budget.
3. Quick entry of an expense or income from the phone in a few taps.
4. Creating a new month copies last month's entries via a review checklist, so recurring expenses aren't retyped.
5. Owners manage the household: members, invitations, unlinking an account, renaming, deleting.
6. Swedish interface, amounts in Swedish kronor with Swedish formatting.

## Non-goals

- Grocery lists, SignalR, real-time updates (later, see "Room to grow").
- React Native / a native app. One responsive web app serves phone and computer.
- Offline support / PWA install. (May be useful for grocery lists later.)
- Any backend change. Everything uses the API as it is today.
- Other sign-in methods than Google; other languages than Swedish; other currencies.
- Marking entries as "recurring" in the data (rejected, see Approaches).

## Anti-goals

- Typing every recurring expense again each month.
- A desktop-first admin UI that's awkward on the phone.
- Components calling `fetch` directly or hand-written copies of API DTOs.
- Secrets or environment-specific URLs in the repo.

## Constraints

- Hosting: Vercel, static files. The API is on Cloud Run on a different domain.
- API CORS allows GET/POST/PUT/DELETE and headers `Authorization`, `Content-Type`, no credentials. The development origin is `http://localhost:3000`, so the dev server runs on port 3000.
- Every API call needs `Authorization: Bearer <Firebase ID token>`.
- Errors are RFC 9457 Problem Details with an `errorCode` extension (e.g. `Month.AlreadyExists`, `Member.InUse`).
- Collections are paginated (`page`, `pageSize`, max 100), returning `{ items, page, pageSize, totalCount, totalPages }`.
- OpenAPI (Swashbuckle) is only exposed in Development, at `/swagger/v1/swagger.json`.
- Entries have no date of their own; "newest first" means by `createdAtUtc`.
- An entry's member must be a participant in that month (`Entry.MemberNotParticipant`).
- The owner's global rules (CLAUDE.md): Clean Architecture layers in the frontend, TypeScript strict, TanStack Query for server state, one Zod schema per form, Vitest + React Testing Library + MSW, Playwright for critical flows.

## Approaches considered

### Platform

| | Approach | Decision |
|---|---|---|
| A | **Responsive web app (Vite SPA)** for phone and computer | **Chosen** by the owner ("both on phone and on computer"). |
| B | React Native app + web app | Rejected for now: twice the UI for two users. The core is kept React-free so a shared package is possible later. |
| C | Next.js | Rejected (builder's call, accepted by the owner): sign-in and all data are client-side with a bearer token, so SSR adds a server and gains nothing. |

### UI kit

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **Tailwind + shadcn/ui** (Radix underneath, vaul drawer for the bottom sheet) | Components are owned code, light, suits phone-first custom screens; a bit more assembly (toasts, number input) | **Chosen** by the owner, confirmed after considering the later SignalR/grocery-list growth |
| B | Mantine | Batteries included, faster admin screens; heavier, distinct look, dependency on its release cycle | Rejected |

### Month screen layout on phone

| | Approach | Decision |
|---|---|---|
| A | Settlement first, entries grouped per person | Rejected |
| B | **Tabs: Utgifter / Inkomster / Avräkning, opening on expenses, with the current transfer pinned at the bottom** | **Chosen** by the owner |

### Recurring expenses

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **Checklist on month creation**: all of last month's entries listed and ticked; untick one-offs, adjust amounts | No API change; a short review each month (which also catches salary changes) | **Chosen** by the owner |
| B | "Repeats monthly" flag per entry; new months copy flagged entries automatically | One-tap creation, but needs a backend change and keeping flags up to date | Rejected |

## Decided by the owner

- Used on both phone and computer → one responsive web app.
- Month screen layout B (tabs, expenses first, pinned transfer strip).
- The food budget is agreed verbally: it's just an amount to type, pre-filled from the previous month. No suggestion or grocery-spend tracking.
- They have recurring expenses → creating a month copies last month's entries via checklist (approach A).
- Swedish interface, Swedish kronor.
- UI kit: Tailwind + shadcn/ui (with vaul). Approving the approach approves its npm packages (listed under Tech stack).
- The app will later grow with SignalR-based shared grocery lists and more; that did not change the choices.

---

## Screens and behaviour

All text in Swedish. Money formatted with `Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK' })` (e.g. `1 240,50 kr`; whole amounts may drop decimals in lists — builder's call). Amount inputs accept both `,` and `.` as decimal separator and allow at most two decimals.

### Sign-in and first run

1. Not signed in → a sign-in page with one button, "Logga in med Google" (Firebase `signInWithPopup`; fall back to redirect on mobile browsers that block popups — builder's call).
2. Signed in → before showing households: `GET /api/me/invitations`, then `POST /api/me/invitations/{id}/acceptance` for each. Failures here are logged to the console and don't block the app (the invitation stays pending and is retried next sign-in).
3. Then `GET /api/households`:
   - One or more → open the last used household (remembered in `localStorage`), else the first, on the current calendar month.
   - None → a page "Du är inte med i något hushåll än" with a form "Namnge ditt hushåll". Submitting `POST /api/households`; a `403 Household.CreationNotAllowed` (or unverified email) shows "Du har inte blivit inbjuden till något hushåll än." and hides the form. (The API exposes no "may I create?" check, so the form is shown and the 403 is handled.)
4. Sign-out in the user menu.

### Layout and navigation

- **Phone:** top bar with household name (tap → household switcher if more than one, and link to settings) and user menu. The month screen is the home screen.
- **Computer (≥ `lg` breakpoint):** sidebar with household switcher, list of months (newest first, from `GET …/months`, paginated with "Visa fler"), and settings link.
- Routes (builder may adjust names): `/logga-in`, `/` (redirect), `/hushall/:householdId/manad/:year-:month`, `/hushall/:householdId/installningar`, `/nytt-hushall`.

### Month screen (`/hushall/:id/manad/2026-12`)

Header: `‹ December 2026 ›` arrows move one calendar month. Below it: "Matbudget 8 000 kr · 4 000 kr per person" (tappable, see Food budget).

The month is found by year/month in the months list (the API has no lookup by year/month; the builder fetches the list and matches — pages of 100 cover more than 8 years). Its detail comes from `GET …/months/{monthId}` (includes incomes, expenses and settlement).

**Phone (layout B):**
- Tabs **Utgifter** (default) / **Inkomster** / **Avräkning**.
- Expense and income lists: newest first; each row shows description, member name, amount. Tap a row → edit sheet (same as quick add, pre-filled, with "Ta bort").
- A strip pinned above the bottom edge shows the transfers ("Anna → Erik 1 240 kr"; several lines if more than one; "Alla är jämnt" if none). Tapping it opens the Avräkning tab.
- A floating "+" button opens quick add.

**Computer:** three columns — Inkomster | Utgifter | Avräkning — with the same rows and an "+ Lägg till" button per list column.

**Avräkning (settlement):** per participant: total income, total expenses, food-account transfer, left over, left over after transfers; then the transfers list; then the food share per person. All from `MonthDetailResponse.settlement`.

### Quick add / edit entry (bottom sheet on phone, dialog on computer)

- Segmented control **Utgift / Inkomst** (pre-selected from the current tab).
- Amount (large, numeric keyboard, focused first), description (max 200), member chips for the month's participants, pre-selected to the signed-in user's member if they're a participant.
- "Lägg till" → `POST …/expenses` or `…/incomes`; edit → `PUT …/{entryId}`; delete → `DELETE` with a confirm.
- After success the sheet closes and the month detail is refetched (TanStack Query invalidation), so the settlement updates.
- Identifying "me": the API doesn't expose which member is the signed-in user. Builder's call: match the Firebase user's display name to a linked member's name; if that fails, remember the last chosen member per household in `localStorage`. (A backend `GET …/members/me` or an `isMe` flag would be cleaner — out of scope, noted under Open for later.)

### Food budget and participants

Tapping the food budget line opens a sheet/dialog: amount (≥ 0) and checkboxes for participants (household members). Save → `PUT …/months/{monthId}` with `foodBudget` and `participantIds`. `409 Month.ParticipantHasEntries` → "Någon du tog bort har inkomster eller utgifter den här månaden."

### Creating a month (approach A)

When the month shown doesn't exist, the screen shows "December 2026 finns inte än" and a "Skapa december" button, which opens the create form:

```
Skapa januari 2027
Matbudget  [ 8 000 ] kr     Deltagare  ☑ Erik ☑ Anna
Kopiera från december:
 ☑ Hyra             Erik   14 500
 ☑ Billån           Anna    6 200
 ☐ Julklappar       Anna    2 300
 ☑ Lön (inkomst)    Erik   32 000   ← amount editable
              [ Skapa månad ]
```

- Source month = the closest earlier existing month (usually the previous one). If none exists: no checklist; budget empty; participants all members.
- Pre-filled: food budget and participants from the source month; every income and expense listed and ticked, amounts editable inline. Incomes and expenses are visually separated.
- Entries whose member isn't ticked as a participant are shown disabled with a note.
- Submit: `POST …/months` (year, month, foodBudget, participantIds), then one `POST` per ticked entry, sequentially or with small concurrency (builder's call).
- Partial failure: the month exists; the screen lists the entries that weren't copied with "Försök igen" (retries only those) and "Hoppa över".
- `409 Month.AlreadyExists` (e.g. the other person just created it) → refetch and show the existing month.

### Deleting a month (builder's call, not confirmed by the owner)

The month screen has a "⋯" menu with "Ta bort månad" (any member; the API allows members to delete months). Confirm dialog ("Alla inkomster och utgifter i december 2026 tas bort.") → `DELETE …/months/{monthId}`, invalidate the months list, stay on the same year/month, which now shows "Skapa …". This is also the undo for a wrongly created or badly copied month.

### Household settings (`/hushall/:id/installningar`)

Everyone can view; actions only render when `household.role === "Owner"`.

```
Hemma                         [byt namn]
Medlemmar
  Erik   ägare   ✓ inloggad
  Anna           ✓ inloggad      [koppla bort]
  Liv            ej inloggad     [bjud in…] [byt namn] [ta bort]
  [+ lägg till medlem]
Väntande inbjudningar          (owner only: the API lets only owners list them)
  friend@gmail.com               [återkalla]
  [+ bjud in med e-post]
Farozon:  [ta bort hushåll]
```

- Add member: name → `POST …/members`. Rename: `PUT`. Delete: `DELETE` (409 `Member.InUse` → "Medlemmen finns med i en månad och kan inte tas bort."; `Member.IsOwner` similarly).
- Invite: email, optional "blir medlem" select of unlinked members → `POST …/invitations`. 409 `Invitation.AlreadyExists` / `Invitation.AlreadyMember` → Swedish messages. The invited person just signs in with that Google account; the UI tells the owner so ("Be personen logga in med det Google-kontot.").
- Unlink: confirm → `DELETE …/members/{id}/user-link`.
- Rename household: `PUT`. Delete household: confirm by typing the name → `DELETE`, then go to `/`.

### Loading, empty and error states

- Skeleton rows while loading; empty lists say so ("Inga utgifter än").
- Problem Details are mapped once (in the API client layer) to `{ status, errorCode?, title, detail }`. A single `errorCode → Swedish message` table supplies user-facing text; unknown codes fall back to a generic message.
- `401` → sign out and go to `/logga-in`. `404` on a household → back to `/`.
- Mutations show a toast on success/failure (shadcn `sonner`).

## Architecture

Feature-organized, layers pointing inward: `UI components → hooks → services (API client) → domain`.

```
src/
  app/                 router, providers (QueryClient, Auth), layout shells
  shared/
    api/               generated schema types, openapi-fetch client, auth middleware, problem mapping
    auth/              Firebase init, AuthProvider, useAuth
    domain/            money parse/format, month (year-month) helpers — pure TS
    ui/                shadcn components + shared presentational components
    i18n/              Swedish strings and error-code messages
  features/
    households/        api hooks, components, pages (switcher, create, settings)
    members/
    invitations/       incl. auto-accept on sign-in
    months/            month screen, create-month with copy checklist, food budget
    entries/           lists, quick add/edit sheet
    settlement/
```

- `shared/domain` and `shared/api` do not import React, so they can move to a shared package (React Native, or grocery lists) later.
- Hooks wrap TanStack Query (`useMonth`, `useCreateEntry`, …) with one query-key factory per feature. Components only use hooks.
- Config from Vite env vars (`VITE_API_BASE_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`), with `.env.example` committed and real values in `.env.local` / Vercel. Validated at startup with Zod.

## Tech stack (approved packages)

- Vite, React, TypeScript (strict), React Router
- `@tanstack/react-query`
- `firebase` (Auth only)
- `openapi-typescript` (dev) + `openapi-fetch`
- `react-hook-form`, `zod`, `@hookform/resolvers`
- Tailwind CSS, shadcn/ui (and its Radix dependencies, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`), `vaul` (drawer), `sonner` (toasts)
- Dev: Vitest, `@testing-library/react`, `@testing-library/user-event`, `jsdom`, MSW, Playwright, ESLint, Prettier

Anything beyond this list needs the owner's approval.

## API types

- `npm run api:sync` fetches `http://localhost:5212/swagger/v1/swagger.json` (URL overridable) from the locally running API into `openapi/life-puzzle.json` (committed).
- `npm run api:types` generates `src/shared/api/schema.d.ts` from it (committed, so CI and Vercel don't need the API).
- When the backend contract changes, re-run both and commit.

## Testing

- Unit tests (Vitest): money parsing/formatting, month helpers, copy-checklist building (participants filtering), problem-detail mapping.
- Component/feature tests (RTL + MSW mocking the API at the network boundary): quick add, edit/delete entry, food budget update incl. 409, create month with copy and partial failure + retry, settings owner vs member, first-run (no household / creation forbidden), auto-accept of invitations. Firebase auth is replaced by a test `AuthProvider` value.
- Playwright (against `vite preview` + MSW in the browser, builder's call): sign-in stub → add expense → settlement updates; create a month copying entries.
- `npm run typecheck`, `lint`, `test` must pass before work is called done.

## Deployment

- Git (builder's call): `git init` on `main`, remote `https://github.com/AndreasLasses404/life-puzzle-fe`; feature work on branches with PRs. `.superpowers/` in `.gitignore`.
- CI (builder's call): a GitHub Actions workflow on PRs and `main` running install, typecheck, lint, unit/component tests, build and Playwright.
- Creating the Vercel project and entering its env vars is an owner task (it needs the owner's Vercel account); the repo provides `vercel.json` and `.env.example`.
- Vercel project from the GitHub repo, framework preset Vite, SPA rewrite of all paths to `index.html` (`vercel.json`).
- Env vars in Vercel as listed above.
- Owner tasks outside this repo: add the Vercel domain to Firebase authorized domains and to the API's `Cors__AllowedOrigins__N`.

## Room to grow (not built now)

- Grocery lists as `features/grocery-lists`. A SignalR client (`@microsoft/signalr`, needs approval then) lives in `shared/realtime` and updates TanStack Query caches from hub messages.
- Backend notes for then: Cloud Run WebSocket requests time out after at most 60 minutes, so the client needs automatic reconnect; the browser hub connection must send the token as `access_token` in the query string, and the API must read it from there; the client uses `withCredentials: false` to match the CORS policy.

## Left to the builder

- Exact component breakdown, route names, styling details and colour palette (clean, neutral; light mode first).
- Popup vs redirect sign-in per browser; concurrency of the copy POSTs.
- How "me" is guessed (see Quick add) until the backend can say it.

## Open for later (backend ideas, not in scope)

- An endpoint or flag telling the frontend which member is the signed-in user.
- Lookup of a month by year/month instead of scanning the list.
- A server-side "create month from previous" endpoint that copies entries atomically.
