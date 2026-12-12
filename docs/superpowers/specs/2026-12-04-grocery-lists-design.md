# Inköpslista (grocery lists) — frontend design

Date: 2026-12-04 · Status: draft for approval

## Intent

The household shares grocery lists. Both partners see the same lists, and a change one of them
makes (adding "mjölk", ticking it off in the store) shows up on the other's phone within a second,
pushed over SignalR. It is the second household section after Ekonomi (see the sections registry
in `src/features/households/navigation/sections.ts`). Skafferi (pantry) comes later and is out of
scope.

## Goals

- A household can have **any number of named lists**, navigated like months: nested under the
  section in the sidebar / burger drawer, one URL per list.
- Fast in-store use: add an item from the top of the list, tick with one tap, ticked items move out
  of the way.
- Live: other members' changes to lists and items appear without reloading; after a dropped
  connection the screen catches up on its own.

## Non-goals

- Pantry, recipes, categories/aisle sorting, item assignment to people.

> **Update:** reordering unticked items is now supported: drag a ⠿ handle (mouse or touch), or use
> the keyboard (Space/Enter to pick up and drop, arrows to move, Escape to cancel), to move an item
> inside its category or into another shown category. The order is saved per category through
> `MoveGroceryItem` and synced to other devices with `GroceryItemsReordered`. Categories can be
> reordered by drag too (a ⠿ handle in each category header, same mouse, touch and keyboard
> controls; "Utan kategori" stays last and has no handle): the new order is saved through
> `ReorderGroceryCategories` and synced to other devices with `GroceryCategoriesReordered`. While
> dragging, a placeholder gap opens at the landing place and the neighbours slide (animations are
> off under `prefers-reduced-motion`).
- Offline editing (queueing changes while offline). Reads may show cached data; writes need a
  connection.
- Showing who changed what, or presence ("Anna is viewing").

## Anti-goals (failure even if it "works")

- A tick that waits for a round-trip before it shows. Ticking must feel instant.
- A screen that silently stays stale after the phone slept or lost signal.
- Your own change flickering (e.g. ticked → unticked → ticked) because a refetch or echoed event
  raced the optimistic update.

## Backend (already built, `life-puzzle` branch `feature/grocery-lists`, commit `f5b7ea8`, not pushed)

REST, all under `api/households/{householdId}/grocery-lists`, household members only:

| Verb | Path | Body / result |
|------|------|---------------|
| GET | `/` `?page&pageSize` (max 100) | `PagedResponse<GroceryListResponse>`, newest first |
| GET | `/{listId}` | `GroceryListDetailResponse` (list + all items, oldest item first) |
| POST | `/` | `{ name }` (≤100) → 201 `GroceryListResponse` |
| PUT | `/{listId}` | `{ name }` → 200 `GroceryListResponse` |
| DELETE | `/{listId}` | 204 (deletes its items) |
| GET | `/{listId}/items` | paged items (not needed: detail includes items) |
| POST | `/{listId}/items` | `{ name (≤200), quantity? (≤50) }` → 201 `GroceryItemResponse`; 409 `GroceryList.Full` at 500 items |
| PUT | `/{listId}/items/{itemId}` | `{ name, quantity?, isChecked }` full replace → 200 |
| DELETE | `/{listId}/items/{itemId}` | 204 |

Shapes: `GroceryListResponse { id, householdId, name, createdAtUtc, updatedAtUtc? }`,
`GroceryItemResponse { id, groceryListId, name, quantity?, isChecked, createdAtUtc, updatedAtUtc? }`.
Error codes: `GroceryList.NotFound`, `GroceryItem.NotFound`, `GroceryList.Full`.

SignalR hub `{apiBaseUrl}/hubs/households` (renamed from `/hubs/grocery-lists` by backend commit `604b4e8` on
`feature/pantry`, which builds on the grocery-lists commit; the same connection will also carry pantry
events — the frontend ignores those until the Skafferi section exists):

- Auth: Firebase ID token as `access_token` query parameter (`accessTokenFactory`). The server
  closes the connection when the token expires (1 h); the client must reconnect with a fresh token.
- Client → server: `JoinHousehold(householdId)` (throws `HubException` if not a member),
  `LeaveHousehold(householdId)`. Group membership is lost on reconnect, so join again every time.
- Server → client events: `GroceryListCreated|Updated(GroceryListResponse)`,
  `GroceryListDeleted({ householdId, groceryListId })`, `GroceryItemCreated|Updated(GroceryItemResponse)`,
  `GroceryItemDeleted({ householdId, groceryListId, groceryItemId })`. Events also go to the member who
  made the change (no "except caller").
- A send failure on the server is only logged: clients are expected to refetch on (re)connect.

The frontend does not depend on the backend being merged, but the generated types do: regenerate
`openapi/life-puzzle.json` + `schema.d.ts` from that branch (`npm run api:sync` against a locally
running API, then `npm run api:types`). Hub event payloads are not in OpenAPI; type them from the
generated REST schemas (`GroceryListResponse`, `GroceryItemResponse`) plus two small hand-written
deleted-event types in `features/grocery-lists/realtime/events.ts`.

## Approaches considered

- **A. Events patch the TanStack Query cache — chosen.** One hub connection per open section;
  each event upserts/removes by id with `setQueryData`; on connect/reconnect re-join and invalidate
  the grocery queries. Instant for the partner, no extra requests; events carry the same bodies as
  REST so own optimistic writes and echoes converge.
- **B. Events trigger refetches (`invalidateQueries`).** Less code, can't drift, but a GET per
  remote change (noticeable on a weak in-store signal) and refetches can overwrite in-flight
  optimistic ticks.
- **C. Separate realtime store beside TanStack Query.** Rejected: duplicates server state.

## Decisions

### Package

Add `@microsoft/signalr` (official client). Approved in conversation.

### Routes and navigation

- Section entry in `householdSections`: label **Inköpslista**, icon `ShoppingCart`, root
  `paths.groceryLists(id)` = `/hushall/:id/inkopslistor`, `SubNav` = the lists nav.
- Routes under `HouseholdLayout`:
  - `inkopslistor` → `GroceryListsLayout` (owns the realtime connection, renders `<Outlet />`)
    - index → `GroceryListsHome`: redirect to the last-used list of this household if it still
      exists, else the newest list; with no lists, an empty state "Inga inköpslistor än" with
      "Skapa lista".
    - `:listId` → `GroceryListPage`.
- Add `paths.groceryLists(householdId)` and `paths.groceryList(householdId, listId)` to
  `shared/routes/paths.ts`.
- SubNav (`GroceryListsNav`): lists newest first (same order as the API, like months), each a
  NavLink with `aria-current="page"` when open; a "+ Ny lista" button at the bottom opens the
  name sheet. Fetch one page of 100 (the API maximum) — paging beyond 100 lists is deferred like
  months.
- Last-used list remembered per household in `safeStorage` (key `lp.lastGroceryList.<householdId>`),
  set when a list page renders; cleared when that list is deleted.

### List page

```
‹ ICA Maxi                         ⋯   (Byt namn / Ta bort lista)
┌──────────────────────────────┐
│ Lägg till vara…   [mängd] [+]│   always on top; Enter submits
└──────────────────────────────┘
☐ Mjölk                    2 l
☐ Ägg                      12
☐ Kaffe
── Avbockat (2) ─────── Rensa ──
☑ ~~Bröd~~
☑ ~~Smör~~
```

- Header: list name (h1) and a `⋯` menu with **Byt namn** (name sheet) and **Ta bort lista**
  (confirm dialog, like `MonthMenu`; on success navigate to the section root).
- Add form: name (required, ≤200, trimmed) + optional quantity (≤50); one Zod schema. After a
  successful add the name field is cleared and keeps focus so several items can be typed in a row.
  `GroceryList.Full` → inline "Listan är full (max 500 varor)."
- Unticked items oldest first (API order); ticked items in a separate "Avbockat (n)" group below,
  same relative order.
- Tap the checkbox/row → toggle `isChecked` via PUT with the item's current name/quantity,
  **optimistically**. Tap the name → item sheet (`ResponsiveSheet`) to edit name/quantity or
  "Ta bort vara".
- **Rensa** on the Avbockat group: deletes all ticked items (one DELETE each, in parallel),
  optimistically removed; failures restore those items and show one toast "Några varor kunde inte
  tas bort." No confirm dialog (ticked items are already done).
- Loading skeleton, `ErrorRetry` on load errors, 404 → treated like a deleted list (below).
- Swedish UI strings; add the three error codes to `shared/i18n/errorMessages.ts`:
  `GroceryList.NotFound` "Listan hittades inte.", `GroceryItem.NotFound` "Varan hittades inte.",
  `GroceryList.Full` "Listan är full (max 500 varor)."

### Data layer (`features/grocery-lists/api`)

- Query keys in `groceryListKeys.ts`: `all(householdId)`, `lists(householdId)`,
  `detail(householdId, listId)`.
- `useGroceryLists(householdId)` → lists page; `useGroceryList(householdId, listId)` → detail.
- Mutations: create/rename/delete list; add/update(toggle, edit)/delete item; clear checked.
  Item mutations update the detail cache optimistically (`onMutate` snapshot + rollback on error,
  toast on error via the existing error mapping). Create item is **not** optimistic (server assigns
  the id; it appears on the 201, typically <300 ms) — the input clears on success.
- On success, write the server's response into the cache (same upsert as the realtime handler),
  rather than invalidating.

### Realtime (`features/grocery-lists/realtime`)

- `createGroceryHubConnection({ baseUrl, getToken })` in the feature — builds a
  `HubConnection` with `accessTokenFactory: getToken` (the existing `useAuth().getIdToken`, which
  returns a fresh token when needed) and `withAutomaticReconnect()`. Hub URL from `env.apiBaseUrl`
  + `/hubs/households`; no new env var.
- `useGroceryRealtime(householdId)`, called by `GroceryListsLayout`:
  - start → `JoinHousehold` → invalidate `groceryListKeys.all(householdId)` (catch up);
  - `onreconnected` → join again → invalidate;
  - `onclose` (auto-reconnect gave up, or the server closed on token expiry) → start again with
    back-off (fresh token), then join + invalidate;
  - when the tab becomes visible again and the connection is not `Connected`, restart;
  - on unmount / household change: `LeaveHousehold` (best effort) and `stop()`.
  - Events → pure cache reducers in `features/grocery-lists/domain/groceryCache.ts`
    (`upsertList`, `removeList`, `upsertItem`, `removeItem`), applied with `setQueryData` to the
    lists query and the affected detail query. Events for a household other than the current one
    are ignored. Reducers are idempotent so a member's own echoed event is a no-op.
  - Exposes connection state (`connected | reconnecting | offline`). The list page shows a small
    "Återansluter…" note while not connected; nothing when connected.
- **Echo vs. optimistic race:** an echo of your own toggle arrives while the PUT is in flight and
  carries the same state, so it agrees. To avoid an *older* event overwriting a *newer* optimistic
  state (double-tap), the item reducer ignores an incoming item whose `updatedAtUtc` is older than
  the cached one; while an item has a pending mutation, events for it are skipped (the mutation's
  own response settles it).
- **Deleted while viewing:** when `GroceryListDeleted` (or a 404) hits the open list, navigate to
  the section root (which picks another list or the empty state) and toast "Listan togs bort."
- Join failure (`HubException`, e.g. removed from household): stop the connection, show nothing
  extra; the REST calls will 403/404 and the existing handling applies.

### Testing

- Unit (Vitest): cache reducers (idempotency, ordering, stale-event guard); last-used list storage;
  add-item schema.
- Component (RTL + MSW): list page — add, tick moves to Avbockat, edit, delete, Rensa with a
  partial failure, Full error, deleted-while-viewing; GroceryListsHome redirect/empty state;
  sub-nav. Realtime is injected: `useGroceryRealtime` takes its connection from a small context
  (`GroceryHubProvider`) so tests pass a fake connection object with `on`/`invoke`/`start`/`stop`
  and emit events manually — no real SignalR in jsdom.
- E2E (Playwright, mocked API as today): create a list, add and tick items on phone and desktop.
  The e2e build uses a fake hub (no events), so live sync is covered by component tests.

### Delivery

- Frontend work on a new branch `feature/grocery-lists` cut from `feature/frontend-v1`, opened as its
  own PR (based on `feature/frontend-v1` until PR #1 merges, then retargeted to `main`).
- Deploying it needs the backend branch `feature/pantry` (which contains `feature/grocery-lists`)
  pushed and deployed first; the frontend PR says so.

## Left to the builder

- Exact component split inside `features/grocery-lists/{api,components,domain,realtime}`.
- Visual details (spacing, strike-through style, icon choices beyond the section icon).
- Back-off timings for restarting after `onclose`.
- How the fake hub is wired into the e2e build (alongside `E2eAuthProvider`).
