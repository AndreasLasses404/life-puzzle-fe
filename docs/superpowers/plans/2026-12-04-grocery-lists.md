# Inköpslista (grocery lists) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Inköpslista section: any number of shared grocery lists per household, with live updates over SignalR.

**Architecture:** New feature folder `src/features/grocery-lists/{domain,api,realtime,components}`. Server state in TanStack Query; SignalR events are applied to the Query cache by pure reducers (approach A in the spec). One hub connection per open section, injected through a context so tests and the e2e build use a fake.

**Tech Stack:** React 19, TypeScript strict, react-router 7, TanStack Query 5, openapi-fetch, react-hook-form + Zod, `@microsoft/signalr` (new), Vitest + RTL + MSW, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-grocery-lists-design.md` — read it before any task.

## Global Constraints

- Branch: `feature/grocery-lists` (already checked out). Commit after every task; message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- All UI copy Swedish, exactly as written in this plan/spec.
- List name 1–100 chars (trimmed); item name 1–200; quantity 0–50, blank → `null`. List cap 500 items (`GroceryList.Full`).
- Lists newest first; items oldest first (API order) — never re-sort client-side by anything else.
- Hub path `${env.apiBaseUrl}/hubs/grocery-lists`; methods `JoinHousehold(householdId)`, `LeaveHousehold(householdId)`; events `GroceryListCreated|Updated|Deleted`, `GroceryItemCreated|Updated|Deleted`.
- Components never call `useApi` or SignalR directly — only hooks from `api/` and `realtime/`. All URLs via `shared/routes/paths.ts`.
- Done = `npm run typecheck && npm run lint && npm test` green (and `npm run e2e` from Task 8 on).

## Review Focus

1. **Double tap on a checkbox** while the first PUT is in flight → the item ends in the state of the last tap, and the echoed events of the first tap don't flip it back. (Task 3 test `toggle twice ends unchecked`, Task 4 test `skips events for items with a pending mutation`.)
2. **Phone wakes up / tab becomes visible with a closed connection** → connection restarts, re-joins, grocery queries refetch. (Task 4 test `restarts on visibilitychange when disconnected`.)
3. **Partner deletes the item you have open in the edit sheet** → the sheet closes, no error. (Task 7 test `closes the item sheet when the item is deleted remotely`.)
4. **Whitespace-only name or blank quantity** → "Ange en vara"; blank quantity sent as `null`. (Task 2 schema tests.)
5. **Event for a list whose detail isn't cached / lists query not loaded** → nothing is created in the cache, no crash. (Task 2 reducer tests `returns undefined when cache is empty`, `ignores items of another list`.)

---

### Task 1: Dependencies, API types, paths, error codes

**Files:**
- Modify: `package.json`, `package-lock.json` (add `@microsoft/signalr`)
- Modify: `openapi/life-puzzle.json`, `src/shared/api/schema.d.ts` (regenerated)
- Modify: `src/shared/api/types.ts`
- Modify: `src/shared/routes/paths.ts`, `src/shared/routes/paths.test.ts`
- Modify: `src/shared/i18n/errorMessages.ts`

**Interfaces:**
- Produces: types `GroceryListResponse`, `GroceryListDetailResponse`, `GroceryItemResponse` from `@/shared/api/types`; `paths.groceryLists(householdId: string): string` → `/hushall/:id/inkopslistor`; `paths.groceryList(householdId: string, listId: string): string` → `/hushall/:id/inkopslistor/:listId`.

- [ ] **Step 1:** `npm install @microsoft/signalr` (approved in conversation).
- [ ] **Step 2: Regenerate the spec from the backend branch.** In `/mnt/c/Users/dewen/projects/life-puzzle` (branch `feature/grocery-lists`) start the API with a database: `FIREBASE_PROJECT_ID=life-puzzle-dev docker compose up --build -d` (API on :8080). Then here: `API_SPEC_URL=http://localhost:8080/swagger/v1/swagger.json npm run api:sync && npm run api:types`, then `docker compose down` in the backend. Expected: `schema.d.ts` contains `"/api/households/{householdId}/grocery-lists/{groceryListId}/items"` and `GroceryItemResponse` with `isChecked: boolean` required. If `docker compose` can't start, stop and report — do not hand-write the schema.
- [ ] **Step 3:** Add the three aliases to `types.ts`.
- [ ] **Step 4: Failing test** in `paths.test.ts`:
```ts
it('builds grocery list URLs', () => {
  expect(paths.groceryLists('h1')).toBe('/hushall/h1/inkopslistor')
  expect(paths.groceryList('h1', 'l1')).toBe('/hushall/h1/inkopslistor/l1')
})
```
- [ ] **Step 5:** Implement both builders; add to `errorMessagesByCode`: `'GroceryList.NotFound': 'Listan hittades inte.'`, `'GroceryItem.NotFound': 'Varan hittades inte.'`, `'GroceryList.Full': 'Listan är full (max 500 varor).'`.
- [ ] **Step 6:** `npm run typecheck && npm test -- src/shared` → PASS.
- [ ] **Step 7:** Commit `feat(grocery-lists): signalr client, generated types, paths`.

### Task 2: Domain — cache reducers, item form schema, last-used list

**Files:**
- Create: `src/features/grocery-lists/domain/groceryCache.ts` + `.test.ts`
- Create: `src/features/grocery-lists/domain/groceryItemForm.ts` + `.test.ts`
- Create: `src/features/grocery-lists/lastGroceryList.ts` + `.test.ts`

**Interfaces (Produces):**
```ts
// groceryCache.ts — all pure, never mutate input, return the same reference when nothing changes
type Lists = GroceryListResponse[] | undefined
type Detail = GroceryListDetailResponse | undefined
upsertList(lists: Lists, list: GroceryListResponse): Lists      // replace by id, else insert keeping createdAtUtc DESC
removeList(lists: Lists, listId: string): Lists
applyListToDetail(detail: Detail, list: GroceryListResponse): Detail  // name/updatedAtUtc when detail.id === list.id
upsertItem(detail: Detail, item: GroceryItemResponse, opts?: { force?: boolean }): Detail
  // ignore if detail undefined or detail.id !== item.groceryListId;
  // unless force, ignore when cached item's stamp is strictly newer (stamp = updatedAtUtc ?? createdAtUtc, Date.parse);
  // insert keeps createdAtUtc ASC
removeItem(detail: Detail, itemId: string): Detail
partitionItems(items: GroceryItemResponse[]): { toBuy: GroceryItemResponse[]; checked: GroceryItemResponse[] } // order preserved

// groceryItemForm.ts
groceryItemSchema  // z.object({ name: trim, min 1 'Ange en vara', max 200 'Högst 200 tecken'; quantity: trim, max 50 'Högst 50 tecken' })
type GroceryItemFormValues = z.infer<typeof groceryItemSchema>
toItemBody(values: GroceryItemFormValues): { name: string; quantity: string | null } // '' → null

// lastGroceryList.ts — via shared/lib/safeStorage, key `lp.lastGroceryList.${householdId}`
getLastGroceryListId(householdId: string): string | null
setLastGroceryListId(householdId: string, listId: string): void
clearLastGroceryListId(householdId: string, listId: string): void // only if it is the stored one
```

- [ ] **Step 1: Failing tests** (`groceryCache.test.ts`), with fixtures built inline:
  - `upsertList inserts newest first and replaces by id`
  - `returns undefined when cache is empty` (every reducer with `undefined` input → `undefined`)
  - `upsertItem ignores items of another list`
  - `upsertItem keeps the newer cached item` (cached `updatedAtUtc` 12:00:05, incoming 12:00:01 → same reference) and `force overrides it`
  - `upsertItem is idempotent` (same item twice → `toEqual` after first)
  - `upsertItem inserts by createdAtUtc ascending`
  - `removeItem / removeList of unknown id return the same reference`
  - `partitionItems splits by isChecked and keeps order`
- [ ] **Step 2: Failing tests** (`groceryItemForm.test.ts`): `'  '` name → issue message `Ange en vara`; 201-char name → `Högst 200 tecken`; 51-char quantity → `Högst 50 tecken`; `toItemBody({ name: ' Mjölk ', quantity: ' ' })` after parse → `{ name: 'Mjölk', quantity: null }`.
- [ ] **Step 3: Failing tests** (`lastGroceryList.test.ts`): set/get per household; `clear` with another id leaves it; storage throwing → `get` returns `null` (mock `localStorage.getItem` to throw).
- [ ] **Step 4:** Run `npm test -- src/features/grocery-lists` → FAIL (modules missing).
- [ ] **Step 5:** Implement the three modules.
- [ ] **Step 6:** Run → PASS. Commit `feat(grocery-lists): cache reducers, item form schema, last-used list`.

### Task 3: Data layer — query keys, queries, mutations

**Files:**
- Create: `src/features/grocery-lists/api/groceryListKeys.ts`
- Create: `src/features/grocery-lists/api/useGroceryLists.ts` (`useGroceryLists`, `useGroceryList`)
- Create: `src/features/grocery-lists/api/useGroceryListMutations.ts` (list create/rename/delete)
- Create: `src/features/grocery-lists/api/useGroceryItemMutations.ts` (add/update/delete/clear checked + `hasPendingItemMutation`)
- Test: `src/features/grocery-lists/api/useGroceryItemMutations.test.tsx`, `useGroceryListMutations.test.tsx`
- Modify: `src/test/msw/fixtures.ts` (add `groceryListIca`, `groceryItemMilk`, `groceryItemBread` fixtures)

**Interfaces:**
- Consumes: Task 2 reducers; `householdKeys.detail` from `features/households/api/householdKeys`; `unwrap` from `shared/api/apiError`.
- Produces:
```ts
groceryListKeys.all(householdId)           // [...householdKeys.detail(householdId), 'grocery-lists']
groceryListKeys.lists(householdId)         // [...all, 'list']
groceryListKeys.detail(householdId, listId) // [...all, 'detail', listId]
groceryListKeys.itemMutations(householdId, listId) // [...all, 'item-mutation', listId]
useGroceryLists(householdId): UseQueryResult<GroceryListResponse[]>   // page 1, pageSize 100, `.items`
useGroceryList(householdId, listId): UseQueryResult<GroceryListDetailResponse>
useCreateGroceryList(householdId)  // mutate(name: string) → GroceryListResponse; onSuccess upsertList
useRenameGroceryList(householdId, listId) // mutate(name) ; onSuccess upsertList + applyListToDetail
useDeleteGroceryList(householdId)  // mutate(listId) ; onSuccess removeList, clearLastGroceryListId; does NOT remove the detail query (caller navigates first, then calls queryClient.removeQueries)
useAddGroceryItem(householdId, listId)    // mutate({ name, quantity }) ; meta { silent: true }; onSuccess upsertItem
useUpdateGroceryItem(householdId, listId) // mutate({ itemId, name, quantity, isChecked }) ; optimistic
useDeleteGroceryItem(householdId, listId) // mutate({ itemId }) ; optimistic
useClearCheckedItems(householdId, listId) // mutate({ itemIds }) ; optimistic, see below
hasPendingItemMutation(queryClient, householdId, listId, itemId): boolean
```
- Optimistic rules (update/delete/clear), all with `mutationKey: groceryListKeys.itemMutations(...)`:
  - `onMutate`: `cancelQueries(detail)`, remember the previous item(s), apply the change with `upsertItem(..., { force: true })` / `removeItem`.
  - `onSuccess` (update): `upsertItem(response, { force: true })`.
  - `onError`: if `ApiError` 404 → `invalidateQueries(detail)`; else put the previous item(s) back with `upsertItem(prev, { force: true })`. Default MutationCache toast applies (not silent), except clear-checked.
  - `useClearCheckedItems`: `meta: { silent: true }`; `Promise.allSettled` one DELETE per id; failed ids are restored; if any failed, `toast.error('Några varor kunde inte tas bort.')` and reject.
  - `hasPendingItemMutation`: true when a pending mutation under `itemMutations(householdId, listId)` has `variables.itemId === itemId` or `variables.itemIds` includes it.

- [ ] **Step 1: Failing tests** (`renderHook` with providers from `renderWithProviders`'s pieces — follow `src/features/members/api/useMembers.test.tsx`; seed the detail cache with `queryClient.setQueryData`):
  - `toggle shows immediately and keeps the server response` — MSW PUT delayed 50 ms; right after `mutate`, cache item `isChecked === true`; after settle equals response.
  - `toggle twice ends unchecked` — two `mutate` calls (true, then false), PUTs resolve in order; final cache `isChecked === false`.
  - `rolls back on 500 and toasts` — item restored, toast text `Något gick fel. Försök igen.` visible.
  - `refetches on 404 instead of rolling back` — GET detail called again.
  - `clear checked restores the failed ones` — 2 ids, second DELETE 500 → cache contains only the second; toast `Några varor kunde inte tas bort.`
  - `add item surfaces GroceryList.Full` — POST 409 `{ errorCode: 'GroceryList.Full' }` → mutation error is `ApiError` with that code; no toast (silent).
  - `hasPendingItemMutation is true only while the PUT is in flight`.
  - List mutations: `create inserts the list first`, `rename updates lists and detail`, `delete removes from lists and clears last-used`.
- [ ] **Step 2:** Run `npm test -- src/features/grocery-lists/api` → FAIL.
- [ ] **Step 3:** Implement keys, queries and mutations as specified.
- [ ] **Step 4:** Run → PASS; `npm run typecheck`. Commit `feat(grocery-lists): queries and optimistic mutations`.

### Task 4: Realtime — hub abstraction, provider, `useGroceryRealtime`

**Files:**
- Create: `src/features/grocery-lists/realtime/events.ts` (event map + deleted-event types)
- Create: `src/features/grocery-lists/realtime/groceryHub.ts` (`GroceryHubConnection` interface + `createGroceryHubConnection`)
- Create: `src/features/grocery-lists/realtime/noopGroceryHub.ts`
- Create: `src/features/grocery-lists/realtime/GroceryHubProvider.tsx` (+ `useGroceryHubFactory` in `groceryHubContext.ts` to satisfy react-refresh)
- Create: `src/features/grocery-lists/realtime/useGroceryRealtime.ts` + `.test.tsx`
- Create: `src/test/fakeGroceryHub.ts`
- Modify: `src/app/App.tsx` (wrap `RouterProvider` in `GroceryHubProvider`; in the e2e build pass `createConnection={createNoopGroceryHub}`, same `VITE_E2E` constant pattern as the auth provider)
- Modify: `src/test/renderWithProviders.tsx` (option `hub?: () => GroceryHubConnection`, default `createNoopGroceryHub`)

**Interfaces (Produces):**
```ts
// events.ts
interface GroceryListDeletedEvent { householdId: string; groceryListId: string }
interface GroceryItemDeletedEvent { householdId: string; groceryListId: string; groceryItemId: string }
interface GroceryHubEvents {
  GroceryListCreated: GroceryListResponse; GroceryListUpdated: GroceryListResponse; GroceryListDeleted: GroceryListDeletedEvent
  GroceryItemCreated: GroceryItemResponse; GroceryItemUpdated: GroceryItemResponse; GroceryItemDeleted: GroceryItemDeletedEvent
}
// groceryHub.ts — the only file importing @microsoft/signalr
interface GroceryHubConnection {
  readonly isConnected: boolean
  start(): Promise<void>; stop(): Promise<void>
  join(householdId: string): Promise<void>; leave(householdId: string): Promise<void>
  on<E extends keyof GroceryHubEvents>(event: E, handler: (payload: GroceryHubEvents[E]) => void): void
  onReconnecting(cb: () => void): void; onReconnected(cb: () => void): void; onClose(cb: (error?: Error) => void): void
}
createGroceryHubConnection(opts: { baseUrl: string; getToken: () => Promise<string | null> }): GroceryHubConnection
  // HubConnectionBuilder().withUrl(`${baseUrl}/hubs/grocery-lists`, { accessTokenFactory: async () => (await getToken()) ?? '' })
  //   .withAutomaticReconnect().build()
// GroceryHubProvider({ createConnection?, children }) — default factory uses useAuth().getIdToken + env.apiBaseUrl
useGroceryHubFactory(): () => GroceryHubConnection
type GroceryRealtimeStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline'
useGroceryRealtime(householdId: string): GroceryRealtimeStatus
// fakeGroceryHub.ts (tests only)
createFakeGroceryHub(): GroceryHubConnection & {
  emit<E extends keyof GroceryHubEvents>(e: E, p: GroceryHubEvents[E]): void
  joined: string[]; simulateReconnect(): Promise<void>; simulateClose(): void; failNextStart(): void
}
```
- `useGroceryRealtime` behaviour (one connection per mount, created in an effect from the factory):
  - register handlers → `start()` → `join(householdId)` → `invalidateQueries(groceryListKeys.all(householdId))` → `'connected'`.
  - list events: ignore if `payload.householdId !== householdId`; Created/Updated → `upsertList` on lists + `applyListToDetail` on that detail; Deleted → `removeList` + `invalidateQueries(detail)` (the open page sees the 404 — Task 6 handles it).
  - item events: skip when `hasPendingItemMutation(...)`; Created/Updated → `upsertItem` on `detail(householdId, item.groceryListId)`; Deleted → `removeItem`.
  - `onReconnecting` → `'reconnecting'`; `onReconnected` → join + invalidate → `'connected'`.
  - `onClose` → `'offline'`, restart after 2 s, 5 s, 10 s, then every 30 s (start → join → invalidate) until unmounted.
  - `document` `visibilitychange` to visible while not connected → restart immediately.
  - `start`/`join` rejection → treated like a close (back-off), except a `join` error from the hub (`HubException`) → `stop()` and stay `'offline'` without retry.
  - cleanup: remove listener, cancel timers, `leave` (ignore errors), `stop()`.

- [ ] **Step 1: Failing tests** (`useGroceryRealtime.test.tsx`, fake timers only where noted, fake hub injected via `renderWithProviders({ hub })` + a probe component showing the status):
  - `joins the household and becomes connected`
  - `applies item created/updated/deleted events to the open list`
  - `ignores list events for another household`
  - `skips events for items with a pending mutation`
  - `refetches grocery queries after reconnect` (counts MSW GETs)
  - `restarts with back-off after close` (fake timers: 2 s → `start` called again)
  - `restarts on visibilitychange when disconnected`
  - `stops and leaves on unmount`
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement events, hub adapter, noop + fake hubs, provider, hook; wire `App.tsx` and `renderWithProviders`.
- [ ] **Step 4:** `npm run typecheck && npm test` → PASS (all existing tests still green with the noop default). Commit `feat(grocery-lists): live updates over SignalR`.

### Task 5: Section, routes, nav and landing

**Files:**
- Modify: `src/features/households/navigation/sections.ts` (add `{ label: 'Inköpslista', icon: ShoppingCart, to: paths.groceryLists, SubNav: GroceryListsNav }` after Ekonomi)
- Modify: `src/features/households/navigation/MobileNavDrawer.tsx` (also close when the pathname changes: open state stored as the pathname it was opened at)
- Modify: `src/features/households/nameSchema.ts` (`createNameSchema(maxLength = 200)`; keep `nameSchema = createNameSchema()`), `components/NameSheet.tsx` (optional `maxLength` prop)
- Modify: `src/app/router.tsx` (`inkopslistor` → `GroceryListsLayout`, index `GroceryListsHome`, `:listId` `GroceryListPage` — Task 6 creates the page; add the route there)
- Create: `src/features/grocery-lists/GroceryListsLayout.tsx` (calls `useGroceryRealtime`, provides status via `GroceryRealtimeStatusContext`, renders `<Outlet />` + `NewGroceryListSheet` when the `ny` search param is present)
- Create: `src/features/grocery-lists/realtime/GroceryRealtimeStatusContext.ts` (`useGroceryRealtimeStatus(): GroceryRealtimeStatus`)
- Create: `src/features/grocery-lists/GroceryListsHome.tsx`
- Create: `src/features/grocery-lists/components/GroceryListsNav.tsx`
- Create: `src/features/grocery-lists/components/NewGroceryListSheet.tsx`
- Test: `src/features/grocery-lists/GroceryListsHome.test.tsx`, `components/GroceryListsNav.test.tsx`; update `HouseholdLayout.test.tsx` link expectations

**Interfaces:**
- Consumes: Task 3 `useGroceryLists`, `useCreateGroceryList`; Task 2 last-used helpers; Task 4 `useGroceryRealtime`.
- Produces: `NEW_LIST_PARAM = 'ny'` (in `GroceryListsLayout.tsx`'s sibling `newListParam.ts`); `NewGroceryListSheet({ open, onOpenChange })` — NameSheet titled `Ny lista`, `maxLength={100}`, on save creates and navigates to `paths.groceryList(id, created.id)`.
- Copy: nav button `+ Ny lista` is a `<Link to={{ search: '?ny=1' }}>` (so the burger drawer closes on click); empty state heading `Inga inköpslistor än`, button `Skapa lista` (also sets `?ny=1`).

- [ ] **Step 1: Failing tests:**
  - Home: `redirects to the last used list`, `falls back to the newest list when the stored one is gone`, `shows the empty state and creates a list` (type `ICA`, Spara → URL is the new list's path; probe route).
  - Nav: `lists newest first with the open one current`, `+ Ny lista opens the sheet and the drawer closes` (phone drawer flow through `HouseholdLayout`), `rejects a 101-char name with Högst 100 tecken`.
  - HouseholdLayout: section links now `['Ekonomi', …months…, 'Inköpslista', 'Inställningar']` on a month page.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run full suite → PASS.
- [ ] **Step 5:** Commit `feat(grocery-lists): Inköpslista section, list nav and landing`.

### Task 6: List page — show, add, tick

**Files:**
- Create: `src/features/grocery-lists/GroceryListPage.tsx` + `.test.tsx`
- Create: `src/features/grocery-lists/components/AddItemForm.tsx`
- Create: `src/features/grocery-lists/components/GroceryItemRow.tsx`
- Modify: `src/app/router.tsx` (`:listId` route)

**Interfaces:**
- Consumes: `useGroceryList`, `useAddGroceryItem`, `useUpdateGroceryItem` (Task 3), `partitionItems`, `groceryItemSchema`, `toItemBody`, `setLastGroceryListId`, `clearLastGroceryListId` (Task 2), `useGroceryRealtimeStatus` (Task 5).
- Produces: `GroceryItemRow({ item, onToggle, onOpen })` — checkbox (`aria-label` = item name) + a button with the name/quantity that calls `onOpen`. Task 7 passes `onOpen`; in this task it is a no-op prop.

Behaviour: `h1` list name; `AddItemForm` (labels `Vara`, `Mängd`, submit button `Lägg till`; on success reset and focus `Vara`; `GroceryList.Full` → `FormError` showing the mapped message); rows for `toBuy`; if `checked.length`, a section headed `Avbockat (n)` with its rows (name struck through); status `reconnecting|offline` → `<p role="status">Återansluter…</p>`; loading → skeleton; non-404 error → `ErrorRetry`; 404 → `clearLastGroceryListId`, `toast('Listan togs bort.')`, `<Navigate to={paths.groceryLists(householdId)} replace />`; on data → `setLastGroceryListId`.

- [ ] **Step 1: Failing tests** (`appRoutes`, MSW, fake hub):
  - `shows items to buy and an Avbockat group`
  - `adds an item and keeps focus in Vara` (quantity blank → request body `quantity: null`)
  - `ticking moves the item to Avbockat immediately`
  - `shows Listan är full on 409`
  - `remote item created appears` (fake hub `emit('GroceryItemCreated', …)`)
  - `list deleted remotely while open → toast and back to the section` (emit `GroceryListDeleted`, detail GET now 404 → lands on another list / empty state, toast `Listan togs bort.`)
  - `shows Återansluter… while reconnecting`
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS + typecheck + lint.
- [ ] **Step 5:** Commit `feat(grocery-lists): list page with adding and ticking`.

### Task 7: Editing — item sheet, Rensa, list menu

**Files:**
- Create: `src/features/grocery-lists/components/GroceryItemSheet.tsx`
- Create: `src/features/grocery-lists/components/GroceryListMenu.tsx`
- Modify: `src/features/grocery-lists/GroceryListPage.tsx`
- Test: `src/features/grocery-lists/components/GroceryItemSheet.test.tsx`, `GroceryListMenu.test.tsx`, extend `GroceryListPage.test.tsx`

**Interfaces:**
- Consumes: `useUpdateGroceryItem`, `useDeleteGroceryItem`, `useClearCheckedItems`, `useRenameGroceryList`, `useDeleteGroceryList` (Task 3); `NameSheet` with `maxLength` (Task 5); `ResponsiveSheet`, `AlertDialog`, `DropdownMenu` from `shared/ui`.
- Produces: `GroceryItemSheet({ householdId, listId, item: GroceryItemResponse | null, onClose })` — open when `item` non-null; title `Ändra vara`; fields `Vara`/`Mängd` (same schema), `Spara`, destructive `Ta bort vara`. The page passes the *current cached* item by id, so when it disappears (remote delete) `item` becomes `null` and the sheet closes.
- `GroceryListMenu({ householdId, list })` — trigger `aria-label="Fler val för listan"`, items `Byt namn` (NameSheet `Byt namn`, `maxLength={100}`) and `Ta bort lista` (AlertDialog title `Ta bort lista?`, description `` `Listan ${name} och alla varor i den tas bort.` ``, actions `Avbryt` / `Ta bort`; on success navigate to `paths.groceryLists(householdId)` then `queryClient.removeQueries(detail)`).
- Rensa: button `Rensa` in the `Avbockat` header → `useClearCheckedItems` with all checked ids; no confirm.

- [ ] **Step 1: Failing tests:** `edits name and quantity`, `deletes from the sheet`, `closes the item sheet when the item is deleted remotely`, `Rensa removes all ticked items`, `renames the list (nav and heading update)`, `deletes the list after confirming and lands on the section`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS + typecheck + lint.
- [ ] **Step 5:** Commit `feat(grocery-lists): edit items, clear ticked, rename and delete lists`.

### Task 8: E2E, docs, PR

**Files:**
- Modify: `e2e/fixtures/mockApi.ts` (in-memory grocery lists: GET lists/detail, POST list, POST/PUT/DELETE item, following the existing months pattern; start with no lists)
- Create: `e2e/grocery-lists.spec.ts`
- Modify: `README.md` (section "Inköpslista": hub URL derived from `VITE_API_BASE_URL`, needs backend `feature/grocery-lists`, API CORS realtime policy must allow the frontend origin)

- [ ] **Step 1: Test** `e2e/grocery-lists.spec.ts`, both projects: go to `/hushall/<id>/inkopslistor` → `Inga inköpslistor än` → `Skapa lista` → name `ICA` → Spara → URL matches `/inkopslistor/` + heading `ICA`; add `Mjölk` qty `2 l` and `Ägg`; tick `Mjölk` → it is under `Avbockat (1)`; `Rensa` → `Mjölk` gone. Phone: list reachable via `Öppna meny` → `Inköpslista`.
- [ ] **Step 2:** `npm run e2e` → PASS (8 existing + new).
- [ ] **Step 3:** Full gate: `npm run typecheck && npm run lint && npm test && npm run e2e`.
- [ ] **Step 4:** Commit `test(e2e): grocery list flow; docs`. Push and open PR base `feature/frontend-v1` titled `Inköpslista: shared grocery lists with live updates`; body states it requires backend branch `feature/grocery-lists` (local only — owner pushes/deploys it) and ends with the Claude Code attribution line.
