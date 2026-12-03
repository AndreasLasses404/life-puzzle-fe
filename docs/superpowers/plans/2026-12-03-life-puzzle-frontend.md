# Life Puzzle Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A responsive Swedish web app (phone + computer) for the Life Puzzle household-budget API: Google sign-in, month screen with quick entry and settlement, month creation that copies last month's entries, and owner household settings.

**Architecture:** Vite + React SPA deployed statically to Vercel. Feature folders over a React-free core (`shared/domain`, `shared/api`). All HTTP goes through one generated, typed `openapi-fetch` client; server state lives in TanStack Query hooks; components only use hooks.

**Tech Stack:** Vite, React, TypeScript (strict), React Router, TanStack Query, Firebase Auth, openapi-typescript + openapi-fetch, react-hook-form + Zod, Tailwind CSS + shadcn/ui + vaul + sonner, Vitest + React Testing Library + MSW, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-life-puzzle-frontend-design.md` — read it alongside this plan. Screen copy, error texts, layout sketches and the API rules live there.

**Backend:** `/mnt/c/Users/dewen/projects/life-puzzle` (read-only reference). Contracts in `src/LifePuzzle.Contracts`, error codes in `src/LifePuzzle.Application/Common/Errors`.

## Global Constraints

- Only the packages listed in the spec's "Tech stack (approved packages)". Anything else: stop and ask the owner.
- TypeScript `strict`; no `any`; no non-null assertions without a comment.
- Dev server on port **3000** (`vite --port 3000 --strictPort`); the API's dev CORS origin is `http://localhost:3000`.
- All UI text in Swedish. Money via `Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK' })`.
- Components never import `openapi-fetch`, `fetch` or `firebase`; they use hooks. `shared/domain` and `shared/api` never import React.
- API DTO types come only from `src/shared/api/schema.d.ts` (generated); never hand-written.
- Config only from `import.meta.env.VITE_*`, validated in `src/shared/config/env.ts`. No URLs or keys in code.
- HTTP verbs used: GET/POST/PUT/DELETE only (API CORS has no PATCH).
- Paginated GETs pass `pageSize: 100` (API max).
- Git: branch `main` holds only the initial commit (spec + plan + scaffold); all later tasks on branch `feature/frontend-v1`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before every commit: `npm run typecheck && npm run lint && npm test` pass.

## Review Focus

1. **Amount input in Swedish forms** — `"1 240,50"`, `"1240.5"`, `"1 240"` (incl. non-breaking space from pasted formatted text) must parse; `"12,345"` (three decimals), `"-5"`, `"abc"`, `""` must be rejected with a Swedish message, never sent as `NaN`. → Task 2 `parseAmount` tests.
2. **Year boundaries** — `‹` from January 2027 goes to December 2026; creating January 2027 copies from December 2026, not from "month 0". → Task 2 `addMonths` tests, Task 10 source-month test.
3. **The signed-in user isn't a participant** (or their name matches no member) — quick add must open with no member pre-selected and require a choice, not silently post for someone else. → Task 8 test.
4. **Both partners act at once** — creating a month the other just created (`409 Month.AlreadyExists`) shows the existing month; adding an entry to a month just deleted (404) shows a message and refetches. → Task 10 and Task 8 tests.
5. **Expired session** — Firebase refreshes tokens on `getIdToken()`; a 401 from the API must sign out and land on `/logga-in`, not loop or show a blank screen. → Task 4 test.

---

### Task 1: Repository and project scaffold

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `eslint.config.js`, `.prettierrc`, `index.html`, `src/main.tsx`, `src/index.css`, `components.json`, `src/shared/ui/` (shadcn output), `src/shared/lib/cn.ts`, `src/test/setup.ts`, `.gitignore`, `.env.example`, `vercel.json`, `.github/workflows/ci.yml`, `README.md`
- Create: `src/shared/config/env.ts`
- Test: `src/shared/config/env.test.ts`

**Interfaces:**
- Produces: `env: { apiBaseUrl: string; firebase: { apiKey: string; authDomain: string; projectId: string; appId: string } }` and `parseEnv(raw: Record<string, unknown>): typeof env` (throws with a list of missing keys).
- Produces: npm scripts `dev` (port 3000), `build`, `preview` (port 3000), `typecheck` (`tsc -b --noEmit`), `lint`, `format`, `test` (`vitest run`), `test:watch`, `e2e` (`playwright test`), `api:sync`, `api:types` (the latter two filled in Task 3).
- Produces: path alias `@/` → `src/`.

- [ ] **Step 1:** `git init -b main`, `git remote add origin https://github.com/AndreasLasses404/life-puzzle-fe.git`. `.gitignore`: `node_modules`, `dist`, `.env.local`, `.env.*.local`, `.superpowers/`, `playwright-report`, `test-results`, `coverage`.
- [ ] **Step 2:** Scaffold Vite React-TS in place, install the approved packages, set up Tailwind (v4 Vite plugin) and `shadcn init` with components dir `src/shared/ui` and utils at `src/shared/lib/cn.ts`. Add shadcn components: `button`, `input`, `label`, `tabs`, `dialog`, `drawer`, `checkbox`, `dropdown-menu`, `skeleton`, `sonner`, `alert-dialog`, `select`, `card`. Vitest config: `jsdom`, `setupFiles: src/test/setup.ts` (jest-dom matchers, MSW server lifecycle added in Task 3).
- [ ] **Step 3: Write the failing test** `env.test.ts`:
  - `parseEnv returns typed config when all VITE_ keys are present` — input with `VITE_API_BASE_URL: "http://localhost:5212"` etc.; expect `env.apiBaseUrl === "http://localhost:5212"`.
  - `parseEnv throws naming every missing key` — `{}` → error message contains `VITE_API_BASE_URL` and `VITE_FIREBASE_API_KEY`.
  - `parseEnv rejects an apiBaseUrl that is not a URL`.
- [ ] **Step 4:** Run `npm test -- env` → FAIL (module missing).
- [ ] **Step 5:** Implement `parseEnv` with a Zod schema; `env = parseEnv(import.meta.env)`. Trailing `/` stripped from `apiBaseUrl`.
- [ ] **Step 6:** Run `npm test -- env` → PASS.
- [ ] **Step 7:** `.env.example` with the five `VITE_*` keys (dummy values, `VITE_API_BASE_URL=http://localhost:5212`). `vercel.json`: `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }`. CI workflow on `push` to `main` and `pull_request`: Node 24, `npm ci`, typecheck, lint, test, build (with `.env.example` copied to `.env`), Playwright install + `npm run e2e`. README: setup, scripts, env vars, Vercel/Firebase owner tasks from the spec.
- [ ] **Step 8:** Run `npm run typecheck && npm run lint && npm test && npm run build` → all succeed. `npm run dev` serves on 3000.
- [ ] **Step 9: Commit** on `main`: spec, plan, scaffold — `chore: scaffold Vite React app with design and plan`. Then `git switch -c feature/frontend-v1`.

### Task 2: Domain helpers (money, year-month)

**Files:**
- Create: `src/shared/domain/money.ts`, `src/shared/domain/yearMonth.ts`
- Test: `src/shared/domain/money.test.ts`, `src/shared/domain/yearMonth.test.ts`

**Interfaces:**
- Produces: `formatSek(amount: number): string`; `parseAmount(input: string): { ok: true; value: number } | { ok: false; error: 'empty' | 'invalid' | 'negative' | 'tooManyDecimals' }`; `amountSchema` (Zod, uses `parseAmount`, Swedish messages: empty → "Ange ett belopp", invalid → "Ogiltigt belopp", negative → "Beloppet kan inte vara negativt", tooManyDecimals → "Högst två decimaler"); `positiveAmountSchema` (also rejects 0: "Beloppet måste vara större än 0").
- Produces: `type YearMonth = { year: number; month: number }` (month 1–12); `currentYearMonth(now?: Date): YearMonth`; `addMonths(ym: YearMonth, delta: number): YearMonth`; `compareYearMonth(a, b): number`; `toRouteParam(ym): string` (`"2026-12"`); `fromRouteParam(s: string): YearMonth | null`; `formatYearMonth(ym): string` (`"december 2026"`, sv-SE); `monthName(month: number): string` (`"december"`).

- [ ] **Step 1: Write failing tests.**
  - `formatSek(1240.5)` → `"1 240,50 kr"` (compare after normalizing ` `/` ` to space).
  - `parseAmount`: `"1 240,50"`→1240.5; `"1240.5"`→1240.5; `"1 240"`→1240; `" 450 "`→450; `"0"`→0; `"12,345"`→tooManyDecimals; `"-5"`→negative; `"abc"`→invalid; `""`→empty; `"1,2,3"`→invalid.
  - `addMonths({2027,1}, -1)` → `{2026,12}`; `addMonths({2026,12}, 1)` → `{2027,1}`; `addMonths({2026,3}, -15)` → `{2024,12}`.
  - `fromRouteParam("2026-13")`, `("abc")`, `("2026-0")` → `null`; `("2026-12")` → `{2026,12}`.
  - `formatYearMonth({2026,12})` → `"december 2026"`.
- [ ] **Step 2:** Run `npm test -- domain` → FAIL.
- [ ] **Step 3:** Implement. `parseAmount`: strip all whitespace (incl. ` `, ` `), allow one `,` or `.` as decimal separator, regex `^\d+([.,]\d+)?$` after a leading-`-` check.
- [ ] **Step 4:** Run `npm test -- domain` → PASS.
- [ ] **Step 5: Commit** `feat(domain): money and year-month helpers`.

### Task 3: Typed API client and error mapping

**Files:**
- Create: `scripts/api-sync.mjs`, `openapi/life-puzzle.json`, `src/shared/api/schema.d.ts` (generated), `src/shared/api/client.ts`, `src/shared/api/apiError.ts`, `src/shared/api/types.ts`, `src/shared/i18n/errorMessages.ts`
- Create: `src/test/msw/server.ts`, `src/test/msw/fixtures.ts`
- Modify: `src/test/setup.ts` (MSW `listen({ onUnhandledRequest: 'error' })` / `resetHandlers` / `close`)
- Test: `src/shared/api/client.test.ts`, `src/shared/api/apiError.test.ts`

**Interfaces:**
- Produces: `createApiClient(opts: { baseUrl: string; getToken: () => Promise<string | null>; onUnauthorized: () => void }): ApiClient` where `ApiClient = Client<paths>` from openapi-fetch, with middleware that sets `Authorization: Bearer <token>` and calls `onUnauthorized` on 401.
- Produces: `class ApiError extends Error { status: number; errorCode?: string; title?: string; detail?: string; fieldErrors?: Record<string, string[]> }`; `unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T` (throws `ApiError` on error, returns `data`; for 204 returns `undefined as T`).
- Produces: `errorMessage(error: unknown): string` in `errorMessages.ts` — Swedish text by `errorCode` (table covering at least `Household.CreationNotAllowed`, `Household.OwnerRequired`, `Member.InUse`, `Member.IsOwner`, `Member.NotLinked`, `Month.AlreadyExists`, `Month.ParticipantHasEntries`, `Month.InvalidParticipants`, `Entry.MemberNotParticipant`, `Invitation.AlreadyExists`, `Invitation.AlreadyMember`; check the backend `Errors/*.cs` for the exact codes and add the rest), fallback by status (404 → "Hittades inte.", 403 → "Du har inte behörighet.", network/other → "Något gick fel. Försök igen.").
- Produces: `types.ts` re-exports: `HouseholdResponse`, `MemberResponse`, `MonthResponse`, `MonthDetailResponse`, `MonthEntryResponse`, `SettlementResponse`, `InvitationResponse`, `MyInvitationResponse` as `components['schemas'][...]` aliases.
- Produces: MSW `server` and `fixtures` (`household`, `ownerMember` "Erik", `partnerMember` "Anna", `monthDec2026` detail with 2 incomes, 3 expenses and a settlement with one transfer Anna → Erik 1240) for all later tests. Handlers are per-test via `server.use(...)`, typed with `paths`.

- [ ] **Step 1:** `scripts/api-sync.mjs`: fetch `process.env.API_SPEC_URL ?? "http://localhost:5212/swagger/v1/swagger.json"`, write pretty JSON to `openapi/life-puzzle.json`. Scripts: `api:sync` → `node scripts/api-sync.mjs`; `api:types` → `openapi-typescript openapi/life-puzzle.json -o src/shared/api/schema.d.ts`.
- [ ] **Step 2:** Get the spec: in the backend repo, `docker compose up -d --build`, then `API_SPEC_URL=http://localhost:8080/swagger/v1/swagger.json npm run api:sync && npm run api:types`. (Swagger is anonymous in Development.) Verify `schema.d.ts` contains `"/api/households/{householdId}/months/{monthId}"`. If Swashbuckle emits number fields as `number | string` (format `double`/decimal), note it and make `types.ts` aliases convert nothing — the client treats amounts as `number`; confirm by inspecting one month JSON from the API.
- [ ] **Step 3: Write failing tests.**
  - `client sends bearer token from getToken`.
  - `client calls onUnauthorized on 401`.
  - `unwrap throws ApiError with status 409 and errorCode "Month.AlreadyExists"` from a Problem Details body `{ status: 409, title, detail, errorCode }`.
  - `unwrap maps validation problem "errors" to fieldErrors`.
  - `errorMessage returns Swedish text for Member.InUse` → `"Medlemmen finns med i en månad och kan inte tas bort."`; unknown code with status 500 → `"Något gick fel. Försök igen."`; `TypeError` (network) → same generic text.
- [ ] **Step 4:** Run → FAIL. **Step 5:** Implement. **Step 6:** Run → PASS.
- [ ] **Step 7: Commit** `feat(api): generated types, typed client and Problem Details mapping`.

### Task 4: Auth, providers, routing shell and sign-in page

**Files:**
- Create: `src/shared/auth/firebase.ts`, `src/shared/auth/AuthContext.tsx`, `src/shared/auth/useAuth.ts`, `src/shared/api/ApiProvider.tsx`, `src/shared/api/useApi.ts`
- Create: `src/app/App.tsx`, `src/app/router.tsx`, `src/app/RequireAuth.tsx`, `src/app/queryClient.ts`, `src/features/auth/SignInPage.tsx`
- Create: `src/test/renderWithProviders.tsx`
- Test: `src/app/RequireAuth.test.tsx`, `src/features/auth/SignInPage.test.tsx`, `src/shared/api/ApiProvider.test.tsx`

**Interfaces:**
- Produces: `type AuthUser = { uid: string; email: string | null; displayName: string | null }`; `type AuthContextValue = { status: 'loading' | 'signedOut' | 'signedIn'; user: AuthUser | null; signIn(): Promise<void>; signOut(): Promise<void>; getIdToken(): Promise<string | null> }`; `AuthContext`; `FirebaseAuthProvider` (real, uses `onAuthStateChanged`, `signInWithPopup` with `GoogleAuthProvider`, falls back to `signInWithRedirect` when the popup is blocked: `auth/popup-blocked`); `useAuth(): AuthContextValue`.
- Produces: `ApiProvider` (builds the client from `env.apiBaseUrl` + `useAuth().getIdToken`; `onUnauthorized` → `signOut()` then the router sends to `/logga-in`) and `useApi(): ApiClient`.
- Produces: `renderWithProviders(ui, opts?: { auth?: Partial<AuthContextValue>; route?: string; routes?: RouteObject[] })` — fake auth (default signed in as `{ uid: "u1", email: "erik@example.com", displayName: "Erik" }`), fresh `QueryClient` (retry off), real `ApiProvider` with base URL `http://api.test`, `MemoryRouter`. All later UI tests use it.
- Produces: routes `/logga-in`, `/` (index → `HomeRedirect`, Task 5), `/nytt-hushall` (Task 5), `/hushall/:householdId` (layout, Task 6) with children `manad/:yearMonth` (Task 7) and `installningar` (Task 12). Unknown paths → `/`.
- Produces: `queryClient` with `retry: 1` for queries, no retry for 4xx `ApiError`, and global mutation `onError` → `toast.error(errorMessage(e))` unless the mutation sets `meta: { silent: true }`.

- [ ] **Step 1: Write failing tests.**
  - `RequireAuth redirects signed-out users to /logga-in`.
  - `RequireAuth shows nothing but a spinner while status is loading`.
  - `SignInPage calls signIn when "Logga in med Google" is clicked`, and redirects to `/` once `status` is `signedIn`.
  - `ApiProvider signs out and redirects to /logga-in when the API returns 401` (Review Focus 5): MSW returns 401 for `GET /api/households`; render a probe component that queries it; expect `signOut` called and the sign-in page shown, `signOut` called exactly once.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Manual: with a real `.env.local`, `npm run dev`, sign in with Google, see the (empty) home. Skip if no Firebase config is available and say so in the task report.
- [ ] **Step 6: Commit** `feat(auth): Firebase Google sign-in, API provider and routing shell`.

### Task 5: Households: invitation auto-accept, home redirect, first run

**Files:**
- Create: `src/features/households/api/householdKeys.ts`, `src/features/households/api/useHouseholds.ts`, `src/features/households/api/useCreateHousehold.ts`, `src/features/invitations/api/useAcceptPendingInvitations.ts`, `src/features/households/HomeRedirect.tsx`, `src/features/households/CreateHouseholdPage.tsx`, `src/features/households/lastHousehold.ts`
- Test: `src/features/households/HomeRedirect.test.tsx`, `src/features/households/CreateHouseholdPage.test.tsx`, `src/features/invitations/api/useAcceptPendingInvitations.test.tsx`

**Interfaces:**
- Produces: `householdKeys = { all: ['households'], list: () => [...], detail: (id) => [...], members: (id) => [...], invitations: (id) => [...] }`.
- Produces: `useHouseholds()` → `UseQueryResult<HouseholdResponse[]>` (page 1, size 100); `useHousehold(householdId)` (`GET /api/households/{id}`); `useCreateHousehold()` → mutation `(name: string) => HouseholdResponse`, `meta.silent`.
- Produces: `useAcceptPendingInvitations()` → `{ done: boolean }`: on mount (once per signed-in uid) GET `/api/me/invitations`, POST each `/acceptance` sequentially, `console.warn` on failure, then invalidate `householdKeys.all` and set `done`.
- Produces: `getLastHouseholdId(): string | null`, `setLastHouseholdId(id: string): void` (localStorage key `lp.lastHouseholdId`).

- [ ] **Step 1: Write failing tests.**
  - `HomeRedirect accepts pending invitations before listing households` — MSW records call order: `GET /api/me/invitations` → `POST …/acceptance` → `GET /api/households`.
  - `HomeRedirect still lists households when an acceptance fails` (500 on acceptance).
  - `HomeRedirect goes to the last used household's current month` — two households, last id = second; expect path `/hushall/<second>/manad/<currentYearMonth>` (inject `now` via `vi.setSystemTime`).
  - `HomeRedirect falls back to the first household when the stored id isn't in the list`.
  - `HomeRedirect goes to /nytt-hushall when the user has no household`.
  - `CreateHouseholdPage creates a household and navigates to its current month`.
  - `CreateHouseholdPage shows "Du har inte blivit inbjuden till något hushåll än." and hides the form on 403 Household.CreationNotAllowed`.
  - `CreateHouseholdPage requires a name` (Zod: 1–100 chars, trimmed; check `CreateHouseholdRequest.cs` for the exact max).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(households): auto-accept invitations, home redirect and first-run household creation`.

### Task 6: Household layout (phone top bar, desktop sidebar)

**Files:**
- Create: `src/features/households/HouseholdLayout.tsx`, `src/features/households/components/HouseholdSwitcher.tsx`, `src/features/households/components/UserMenu.tsx`, `src/features/months/api/monthKeys.ts`, `src/features/months/api/useMonths.ts`, `src/features/months/components/MonthSidebarList.tsx`, `src/features/members/api/memberKeys.ts`, `src/features/members/api/useMembers.ts`
- Test: `src/features/households/HouseholdLayout.test.tsx`

**Interfaces:**
- Produces: `HouseholdLayout` renders `<Outlet />`; reads `householdId` param; calls `setLastHouseholdId`; on `useHousehold` 404 navigates to `/`. Exposes the household via `useCurrentHousehold(): HouseholdResponse` (context, throws outside the layout).
- Produces: `monthKeys = { list: (householdId) => [...], detail: (householdId, monthId) => [...] }`; `useMonths(householdId)` → `UseQueryResult<MonthResponse[]>` (page 1, size 100, API order newest first — 100 months covers 8+ years, so the spec's "Visa fler" is deferred; note it in the README); `useMembers(householdId)` → `UseQueryResult<MemberResponse[]>`.
- Produces: phone top bar (household name → switcher sheet when >1 household + "Inställningar" link; `UserMenu` with "Logga ut") below `lg`; sidebar at `lg+` with switcher, `MonthSidebarList` (links `formatYearMonth`, current route highlighted) and "Inställningar".

- [ ] **Step 1: Write failing tests.**
  - `shows the household name and a link to Inställningar`.
  - `lists months newest first in the sidebar, linking to /hushall/:id/manad/YYYY-MM`.
  - `navigates to / when the household returns 404`.
  - `switcher lists the user's households and navigates to the chosen one's current month`.
  - `Logga ut calls signOut`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (use `matchMedia`-free CSS: render both bars, hide with `lg:hidden` / `hidden lg:flex`). **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(households): household layout with switcher, sidebar and user menu`.

### Task 7: Month screen (read-only): header, tabs/columns, lists, settlement, transfer strip

**Files:**
- Create: `src/features/months/MonthPage.tsx`, `src/features/months/api/useMonthByYearMonth.ts`, `src/features/months/components/MonthHeader.tsx`, `src/features/months/components/FoodBudgetLine.tsx`, `src/features/entries/components/EntryList.tsx`, `src/features/settlement/components/SettlementView.tsx`, `src/features/settlement/components/TransferStrip.tsx`, `src/features/settlement/memberNames.ts`
- Test: `src/features/months/MonthPage.test.tsx`, `src/features/settlement/components/TransferStrip.test.tsx`

**Interfaces:**
- Consumes: `useMonths`, `useMembers`, `fromRouteParam`, `addMonths`, `formatSek`.
- Produces: `useMonthByYearMonth(householdId, ym)` → `{ status: 'loading' | 'missing' | 'found' | 'error'; month?: MonthDetailResponse; refetch }` (finds the id in `useMonths`, then `GET …/months/{monthId}` under `monthKeys.detail`).
- Produces: `MonthPage` props-free (route-driven); renders a `missing` slot (`<MissingMonth ym />`, filled in Task 10) and the found layout. Invalid `:yearMonth` param → redirect to current month.
- Produces: `EntryList({ entries, memberNames, onSelect(entry), emptyText })` — sorted by `createdAtUtc` desc. `memberNameMap(members): Map<string, string>`.
- Produces: `TransferStrip({ transfers, memberNames, onOpen })` — one line per transfer `"Anna → Erik"` + `formatSek`; `"Alla är jämnt"` when empty.
- Produces: test ids are not used; tests query by role/text.

- [ ] **Step 1: Write failing tests** (fixture `monthDec2026`, route `/hushall/h1/manad/2026-12`):
  - `shows "december 2026" and the food budget line "Matbudget 8 000 kr · 4 000 kr per person"`.
  - `opens on the Utgifter tab with expenses newest first, each with member name and amount`.
  - `Inkomster and Avräkning tabs show incomes and per-person settlement`.
  - `transfer strip shows "Anna → Erik" and "1 240 kr"; clicking it selects Avräkning`.
  - `‹ from 2027-01 navigates to 2026-12` (Review Focus 2).
  - `a month that doesn't exist shows "december 2026 finns inte än"` (placeholder until Task 10 — assert the text only).
  - `invalid param /manad/abc redirects to the current month`.
  - `TransferStrip shows "Alla är jämnt" with no transfers`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Desktop: `lg:grid-cols-3` with Inkomster | Utgifter | Avräkning; phone: shadcn `Tabs` + sticky strip + floating `+` button (inert until Task 8). **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(months): month screen with tabs, lists, settlement and transfer strip`.

### Task 8: Quick add, edit and delete entries

**Files:**
- Create: `src/features/entries/api/useEntryMutations.ts`, `src/features/entries/components/EntrySheet.tsx`, `src/features/entries/entryForm.ts`, `src/features/members/guessMyMemberId.ts`, `src/shared/ui/ResponsiveSheet.tsx`
- Modify: `src/features/months/MonthPage.tsx` (wire `+`, row tap, per-column "+ Lägg till")
- Test: `src/features/entries/components/EntrySheet.test.tsx`, `src/features/members/guessMyMemberId.test.ts`

**Interfaces:**
- Produces: `type EntryKind = 'expense' | 'income'`; `useCreateEntry(householdId, monthId)` → mutation `({ kind, memberId, description, amount })`; `useUpdateEntry(...)` → `({ kind, entryId, memberId, description, amount })`; `useDeleteEntry(...)` → `({ kind, entryId })`. All invalidate `monthKeys.detail`; on 404 also invalidate `monthKeys.list`.
- Produces: `entryFormSchema` (Zod): `kind`, `memberId` (required: "Välj vem"), `description` (trimmed, 1–200: "Ange en beskrivning"), `amount` (`positiveAmountSchema`).
- Produces: `guessMyMemberId(members: MemberResponse[], participantIds: string[], user: AuthUser, lastChosen: string | null): string | null` — linked member whose name equals `displayName` (case-insensitive, trimmed) and is a participant; else `lastChosen` if a participant; else `null`. `getLastChosenMember(householdId)` / `setLastChosenMember(householdId, memberId)` (localStorage `lp.lastMember.<householdId>`).
- Produces: `ResponsiveSheet({ open, onOpenChange, title, children })` — vaul `Drawer` below `lg`, `Dialog` at `lg+` (use a `useMediaQuery('(min-width: 1024px)')` hook in `src/shared/ui/useMediaQuery.ts`).
- Produces: `EntrySheet({ householdId, month, members, initial?: { kind: EntryKind; entry?: MonthEntryResponse }, open, onOpenChange })`.

- [ ] **Step 1: Write failing tests.**
  - `guessMyMemberId`: name match → that member; match but not participant → falls to lastChosen; no match, no lastChosen → `null` (Review Focus 3).
  - `adds an expense: amount "450", description "Internet", member Erik pre-selected → POSTs { memberId, description: "Internet", amount: 450 } to …/expenses and closes`.
  - `Inkomst segment posts to …/incomes`.
  - `with no guessable member nothing is pre-selected and submitting shows "Välj vem"` (Review Focus 3).
  - `amount "12,345" shows "Högst två decimaler" and does not POST`.
  - `tapping a row opens the sheet pre-filled; saving PUTs …/expenses/{id}`.
  - `Ta bort asks for confirmation, then DELETEs and closes`.
  - `a 404 on create shows "Hittades inte." toast and refetches the months list` (Review Focus 4).
  - `400 Entry.MemberNotParticipant shows its Swedish message`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (amount input `inputMode="decimal"`, focused first). **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(entries): quick add, edit and delete entries`.

### Task 9: Food budget and participants

**Files:**
- Create: `src/features/months/api/useUpdateMonth.ts`, `src/features/months/components/FoodBudgetSheet.tsx`
- Modify: `src/features/months/components/FoodBudgetLine.tsx` (opens the sheet)
- Test: `src/features/months/components/FoodBudgetSheet.test.tsx`

**Interfaces:**
- Produces: `useUpdateMonth(householdId, monthId)` → mutation `({ foodBudget: number; participantIds: string[] })` → `PUT …/months/{monthId}`; invalidates detail and list.
- Produces: `FoodBudgetSheet({ householdId, month, members, open, onOpenChange })`; schema: `foodBudget` = `amountSchema` (0 allowed), `participantIds` min 1 ("Minst en deltagare").

- [ ] **Step 1: Write failing tests.**
  - `pre-fills 8 000 and ticks current participants`.
  - `saving PUTs { foodBudget: 9000, participantIds: [...] }`.
  - `409 Month.ParticipantHasEntries shows "Någon du tog bort har inkomster eller utgifter den här månaden." and keeps the sheet open`.
  - `unticking everyone shows "Minst en deltagare"`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(months): edit food budget and participants`.

### Task 10: Create month with copy checklist

**Files:**
- Create: `src/features/months/domain/copyPlan.ts`, `src/features/months/api/useCreateMonthWithEntries.ts`, `src/features/months/components/MissingMonth.tsx`, `src/features/months/components/CreateMonthForm.tsx`
- Modify: `src/features/months/MonthPage.tsx` (render `MissingMonth` in the `missing` state)
- Test: `src/features/months/domain/copyPlan.test.ts`, `src/features/months/components/CreateMonthForm.test.tsx`

**Interfaces:**
- Produces (pure, no React): `findSourceMonth(months: MonthResponse[], target: YearMonth): MonthResponse | null` — latest month strictly before `target`. `type CopyCandidate = { key: string; kind: EntryKind; memberId: string; description: string; amount: number; checked: boolean; disabled: boolean }`; `buildCopyCandidates(source: MonthDetailResponse, participantIds: string[]): CopyCandidate[]` — incomes then expenses, `checked = !disabled`, `disabled` when the member isn't in `participantIds`. Re-run when participants change, keeping user edits by `key` (source entry id).
- Produces: `useCreateMonthWithEntries(householdId)` → `{ create(input: { ym: YearMonth; foodBudget: number; participantIds: string[]; entries: CopyCandidate[] }): Promise<CreateOutcome>; retry(failed: CopyCandidate[]): Promise<CreateOutcome> }` where `CreateOutcome = { monthId: string; failed: CopyCandidate[] } | { alreadyExists: true }`. Creates the month (`meta.silent`), then POSTs checked entries sequentially; collects failures; on `409 Month.AlreadyExists` invalidates the list and returns `{ alreadyExists: true }`. Invalidates list and detail at the end.
- Produces: `MissingMonth({ householdId, ym })` → text `"<månad> <år> finns inte än"` + button `"Skapa <månad>"` opening `CreateMonthForm` (inline on the page, not a sheet). Partial failure view: lists failed entries, buttons "Försök igen" (retry only failed) and "Hoppa över" (go to the month).

- [ ] **Step 1: Write failing tests.**
  - `findSourceMonth` for 2027-01 with months [2026-12, 2026-11] → 2026-12; with [2026-10] → 2026-10; with [] → null; ignores months after target (Review Focus 2).
  - `buildCopyCandidates` disables an entry whose member isn't a participant and leaves it unchecked.
  - `form pre-fills food budget and participants from the source month and lists all entries checked`.
  - `submitting POSTs the month, then only checked entries with edited amounts, then shows the new month`.
  - `with no earlier month the form shows no checklist and ticks all members`.
  - `when 1 of 3 entry POSTs fails, shows that entry with "Försök igen"; retry POSTs only it`.
  - `409 Month.AlreadyExists shows the existing month` (Review Focus 4).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(months): create a month copying last month's entries`.

### Task 11: Delete month

**Files:**
- Create: `src/features/months/api/useDeleteMonth.ts`, `src/features/months/components/MonthMenu.tsx`
- Modify: `src/features/months/components/MonthHeader.tsx`
- Test: `src/features/months/components/MonthMenu.test.tsx`

**Interfaces:**
- Produces: `useDeleteMonth(householdId)` → mutation `(monthId: string)`; removes the detail query, invalidates the list.
- Produces: `MonthMenu({ householdId, month })` — "⋯" dropdown with "Ta bort månad" → `AlertDialog` "Alla inkomster och utgifter i <december 2026> tas bort." / "Ta bort".

- [ ] **Step 1: Write failing tests.** `confirming DELETEs the month and the page then shows "december 2026 finns inte än"`; `cancelling sends nothing`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(months): delete a month`.

### Task 12: Household settings

**Files:**
- Create: `src/features/households/SettingsPage.tsx`, `src/features/households/api/useHouseholdMutations.ts` (rename, delete), `src/features/members/api/useMemberMutations.ts` (create, rename, delete, unlink), `src/features/invitations/api/useInvitations.ts`, `src/features/invitations/api/useInvitationMutations.ts` (create, revoke), `src/features/members/components/MemberRow.tsx`, `src/features/invitations/components/InviteForm.tsx`, `src/features/households/components/DeleteHouseholdDialog.tsx`
- Test: `src/features/households/SettingsPage.test.tsx`, `src/features/invitations/components/InviteForm.test.tsx`

**Interfaces:**
- Consumes: `useCurrentHousehold().role`, `useMembers`, `householdKeys`, `memberKeys`.
- Produces: `useInvitations(householdId, { enabled })` — only enabled for owners (members get 403).
- Produces: `InviteForm({ householdId, unlinkedMembers, onDone })` — email (Zod email, max 320) + optional "Blir medlem" select; after success shows "Be personen logga in med det Google-kontot.".
- Produces: `DeleteHouseholdDialog` — confirm button enabled only when the typed name equals the household name; on success `navigate('/')` and invalidate `householdKeys.all`.

- [ ] **Step 1: Write failing tests.**
  - `member sees members with role and sign-in status but no action buttons and no invitations section, and no invitations request is made`.
  - `owner adds a member (POST …/members) and it appears`.
  - `owner deleting a member in a month shows "Medlemmen finns med i en månad och kan inte tas bort."`.
  - `owner unlinks a linked member after confirming (DELETE …/user-link)`.
  - `owner invites friend@gmail.com as unlinked member Liv → POST { email, memberId }`; `409 Invitation.AlreadyExists` shows its message.
  - `owner revokes a pending invitation`.
  - `owner renames the household (PUT) and the header updates`.
  - `delete household requires typing the name, then DELETEs and navigates to /`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement per the spec sketch. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(households): owner settings for members, invitations and household`.

### Task 13: End-to-end tests and finishing

**Files:**
- Create: `playwright.config.ts`, `e2e/fixtures/mockApi.ts`, `e2e/month.spec.ts`, `e2e/create-month.spec.ts`
- Create: `src/shared/auth/E2eAuthProvider.tsx`; Modify: `src/app/App.tsx` (choose provider)
- Modify: `README.md`

**Interfaces:**
- Produces: when `import.meta.env.VITE_E2E === 'true'` the app uses `E2eAuthProvider` (always signed in as Erik, token `"e2e"`); the switch lives only in `App.tsx`, and `VITE_E2E` is never set in `.env.example` or Vercel. Playwright builds with `VITE_E2E=true` and the `.env.example` values, runs `vite preview` on 3000, and mocks `http://localhost:5212/api/**` with `page.route` from `e2e/fixtures/mockApi.ts` (an in-memory household with Erik + Anna and December 2026). Run at viewport 390×844 (phone) and 1280×800 (desktop) projects.

- [ ] **Step 1: Write failing e2e tests.**
  - `month.spec`: open `/` → lands on the current month of the mocked household → open December 2026 → tap `+`, enter `450`, `Internet` → the expense appears and the transfer strip amount changes (mock recalculates trivially: fixed new settlement response).
  - `create-month.spec`: go to January 2027 → "Skapa januari" → untick one entry → "Skapa månad" → the month shows the copied expenses minus the unticked one.
- [ ] **Step 2:** Run `npm run e2e` → FAIL. **Step 3:** Implement provider switch and mocks. **Step 4:** Run → PASS on both projects.
- [ ] **Step 5:** Final verification: `npm run typecheck && npm run lint && npm test && npm run build && npm run e2e` — all green. Manual smoke against the real API (backend `docker compose up`, real Firebase config in `.env.local`) if available; report if not done.
- [ ] **Step 6: Commit** `test(e2e): add Playwright flows for quick add and month creation`, then hand over to superpowers:finishing-a-development-branch (push the branch, open a PR — only with the owner's go-ahead).
