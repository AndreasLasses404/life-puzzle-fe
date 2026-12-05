# Redesign part 1 (theme, shell, Home, restyle) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the app the new design's theme, a phone bottom-bar navigation with a features sheet, a new Home screen, and restyled Ekonomi, Inköpslista and Inställningar, using only today's API.

**Architecture:** The palette goes into the shadcn CSS variables in `src/index.css`, so shared components restyle at once. `HouseholdLayout` becomes one `max-w-md` phone column with a fixed `BottomNav`; the features sheet is driven by the existing `householdSections` registry. Home is a new feature folder that composes existing query hooks; the settlement summary card is shared by Home and Ekonomi.

**Tech Stack:** React 19, React Router 7, TanStack Query 5, Tailwind 4 + shadcn (`src/shared/ui`), vaul drawer, lucide-react, Vitest + RTL + MSW, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-redesign-shell-design.md`

## Global Constraints

- All UI text Swedish. Canvas copy is translated, never copied in English.
- No new npm packages.
- Existing URLs unchanged: `/hushall/:id/ekonomi/...`, `/hushall/:id/inkopslistor/...`, `/hushall/:id/installningar`.
- Colours only through theme variables / Tailwind theme colours; no hex values in components.
- Phone-only: no `lg:` / `md:` layout variants in the shell or the restyled pages.
- Every action reachable today stays reachable: switch household, sign out, switch month, switch and create grocery lists, add entries, food budget, month menu.
- Fixed bottom bar must never cover content or pinned page controls (use `--bottom-nav-h`).
- After each task: `npm run typecheck`, `npm run lint`, `npm test` pass; after Tasks 3, 4, 5, 6: `npm run e2e` passes.

## Review Focus

1. Current month not created yet → Home summary card says "December är inte skapad än" and links to the month page (Task 4 test).
2. Household with no grocery lists → Home grocery card "Ingen lista än", linking to create one (Task 4 test).
3. Last-used grocery list id points to a deleted list → Home card and section landing fall back to the newest list (Task 4 `pickDefaultList` test).
4. Settlement with no transfers (one member, or already even) → summary card shows "Alla är jämnt", no transfer rows (Task 4 test).
5. Features sheet: tapping the link to the page you're already on still closes it (Task 2 test).

---

### Task 1: Theme, font and app colours

**Files:**
- Modify: `src/index.css`
- Create: `public/fonts/plus-jakarta-sans-latin-wght-normal.woff2`, `public/fonts/plus-jakarta-sans-latin-ext-wght-normal.woff2`, `public/fonts/OFL.txt`
- Modify: `public/manifest.webmanifest`, `index.html`
- Test: `e2e/pwa.spec.ts`

**Interfaces:**
- Produces: Tailwind colours `background, foreground, card, primary, secondary, muted, muted-foreground, accent, border, input, destructive, ring` (new values) plus new `hero`, `hero-muted`, `hero-inset`, `gold`, `warn`, `warn-foreground`, `danger-soft`; `font-sans` = Plus Jakarta Sans; CSS variable `--bottom-nav-h` on `:root`.

- [ ] **Step 1: Branch.** `git switch -c feature/redesign`
- [ ] **Step 2: Add the failing e2e assertion** to `e2e/pwa.spec.ts` (new test):

```ts
test('app colours match the design', async ({ page, request }) => {
  await page.goto('/')
  const href = (await page.locator('link[rel="manifest"]').getAttribute('href')) ?? ''
  const manifest = (await (await request.get(href)).json()) as { theme_color: string; background_color: string }
  expect(manifest.theme_color).toBe('#F8F1EC')
  expect(manifest.background_color).toBe('#F8F1EC')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F8F1EC')
  const font = await (await request.get('/fonts/plus-jakarta-sans-latin-wght-normal.woff2')).headers()
  expect(font['content-type']).toContain('font/woff2')
})
```

- [ ] **Step 3:** Run `npx playwright test e2e/pwa.spec.ts` → FAIL on `theme_color`.
- [ ] **Step 4: Fonts.** Download the variable (wght 200–800) woff2 files for subsets `latin` and `latin-ext` from `https://cdn.jsdelivr.net/fontsource/fonts/plus-jakarta-sans:vf@latest/<subset>-wght-normal.woff2` into `public/fonts/` with the names above; add the SIL OFL 1.1 text as `OFL.txt`.
- [ ] **Step 5: `index.css`.**
  - Two `@font-face` rules (`font-family: 'Plus Jakarta Sans'`, `font-weight: 200 800`, `font-display: swap`, `unicode-range` per subset as fontsource publishes it).
  - `:root` values (hex is fine in this file): background `#F8F1EC`, foreground `#1E2F5C`, card/popover `#FFFFFF` with foreground `#1E2F5C`, primary `#2B4A8B` / primary-foreground `#FFFFFF`, secondary/muted/accent `#F0E4DE` with foregrounds `#1E2F5C`, muted-foreground `#5E6378`, border/input `#E3D3CC`, destructive `#A8564F`, ring `#2B4A8B`, `--radius: 1rem`; new `--hero #1E2F5C`, `--hero-muted #C9D2EA`, `--hero-inset #2B3F75`, `--gold #E6BE74`, `--warn #FBEBC8`, `--warn-foreground #5C4210`, `--danger-soft #F4E3DF`; `--bottom-nav-h: calc(4.75rem + env(safe-area-inset-bottom))`.
  - `@theme inline`: map each new variable to `--color-<name>`; `--font-sans: 'Plus Jakarta Sans', system-ui, sans-serif`.
  - Remove the `@custom-variant dark` line and any `.dark` block.
- [ ] **Step 6:** `manifest.webmanifest` `theme_color` and `background_color` → `#F8F1EC`; `index.html` `<meta name="theme-color" content="#F8F1EC">`.
- [ ] **Step 7:** Run `npx playwright test e2e/pwa.spec.ts`, `npm run build` → PASS.
- [ ] **Step 8: Commit** `feat(theme): design palette, Plus Jakarta Sans and app colours`.

---

### Task 2: Sections registry, features sheet and bottom bar

**Files:**
- Modify: `src/features/households/navigation/sections.ts`
- Create: `src/features/households/navigation/FeaturesSheet.tsx`, `src/features/households/navigation/BottomNav.tsx`
- Test: `src/features/households/navigation/BottomNav.test.tsx`

**Interfaces:**
- Produces:
  - `type TileTone = 'navy' | 'blue' | 'gold' | 'rose'`
  - `interface HouseholdSection { label: string; icon: ComponentType<LucideProps>; to: (householdId: string) => string; subtitle: string; tone: TileTone }` (`SubNav` removed)
  - `householdSections`: `{ label: 'Ekonomi', icon: Wallet, to: paths.economy, subtitle: 'Månadens pengar och överföringar', tone: 'navy' }`, `{ label: 'Inköpslista', icon: ShoppingCart, to: paths.groceryLists, subtitle: 'Det ni behöver handla', tone: 'gold' }`
  - `comingSoonSections: readonly { label: string; icon: ComponentType<LucideProps> }[]` = Skafferi (`Package`), Schema (`CalendarDays`), Matsedel (`CookingPot`), Sysslor (`Check`)
  - `FeaturesSheet({ householdId, open, onOpenChange }: { householdId: string; open: boolean; onOpenChange: (open: boolean) => void })`
  - `BottomNav({ householdId }: { householdId: string })`

Tone → tile classes: navy `bg-hero text-gold`, blue `bg-secondary text-primary`, gold `bg-warn text-warn-foreground`, rose `bg-danger-soft text-destructive`.

- [ ] **Step 1: Write failing tests** in `BottomNav.test.tsx` (render `BottomNav` inside a memory router at `/hushall/h1/ekonomi/manad/2026-12`, with a probe route for each target):
  - `it('links Hem and Inställningar')`: `getByRole('link', { name: 'Hem' })` has `href="/hushall/h1"`; `Inställningar` → `/hushall/h1/installningar`.
  - `it('marks the current section under the centre button')`: `getByRole('button', { name: 'Funktioner' })` has `aria-expanded="false"`, and the text `Ekonomi` is shown in the nav.
  - `it('opens the features sheet with live and coming sections')`: click Funktioner → `getByRole('dialog', { name: 'Funktioner' })`; inside it links `Ekonomi` (with `aria-current="page"` and text `Öppen nu`) and `Inköpslista`; text `Skafferi` present and `queryByRole('link', { name: /Skafferi/ })` is null.
  - `it('closes the sheet when a link is tapped, also the current one')`: open, click `Ekonomi` → dialog gone; open, click `Inköpslista` → dialog gone and probe shows the grocery route.
- [ ] **Step 2:** `npx vitest run src/features/households/navigation` → FAIL (module not found).
- [ ] **Step 3: Implement** the registry change, `FeaturesSheet` (vaul `Drawer`, bottom direction, title "Funktioner", "Ditt hushåll" rows as `NavLink`s with icon tile / label / subtitle / chevron, current one `ring-2 ring-primary` + "Öppen nu", then "Kommer snart" dashed tiles in a 2-column grid; close on any link click the way `MobileNavDrawer.closeOnLinkClick` does) and `BottomNav` (`<nav aria-label="Huvudmeny">` fixed `inset-x-0 bottom-0 mx-auto max-w-md`, height `var(--bottom-nav-h)`, white with top border; Hem `NavLink end` with `House` icon; raised 52px round `bg-primary` centre button with `LayoutGrid` icon, `aria-haspopup="dialog"`, label under it = matching section's label via `useMatch({ path: section.to(id), end: false })`; Inställningar `NavLink` with `Settings` icon). Leave `SectionNav` / `MobileNavDrawer` compiling for now by removing their `SubNav` usage.
- [ ] **Step 4:** Run the tests → PASS.
- [ ] **Step 5: Commit** `feat(nav): bottom bar and features sheet`.

---

### Task 3: Phone shell, and moving what the sidebar held

**Files:**
- Modify: `src/features/households/HouseholdLayout.tsx`, `src/features/households/HouseholdLayout.test.tsx`
- Delete: `src/features/households/navigation/MobileNavDrawer.tsx`, `SectionNav.tsx`, `src/features/households/components/UserMenu.tsx`, `src/features/months/components/MonthSidebarList.tsx`
- Create: `src/features/households/components/AccountCard.tsx` (+ `AccountCard.test.tsx`)
- Modify: `src/features/households/components/HouseholdSwitcher.tsx` (drop its "Inställningar" item)
- Modify: `src/features/households/SettingsPage.tsx` (AccountCard on top)
- Replace: `src/features/grocery-lists/components/GroceryListsNav.tsx` → `GroceryListSwitcher.tsx` (migrate `GroceryListsNav.test.tsx` → `GroceryListSwitcher.test.tsx`)
- Modify: `src/features/grocery-lists/GroceryListPage.tsx` (heading becomes the switcher)
- Modify: `src/features/months/MonthPage.tsx` (pinned controls offset)
- Modify: `e2e/month.spec.ts`, `e2e/grocery-lists.spec.ts`

**Interfaces:**
- Consumes: `BottomNav` (Task 2), `--bottom-nav-h` (Task 1).
- Produces: `AccountCard()` (no props; uses `useAuth`, `useCurrentHousehold`); `GroceryListSwitcher({ householdId, current }: { householdId: string; current: GroceryListResponse })` — a dropdown whose trigger is the `<h1>` text `current.name` with a chevron, items = every list (current marked `aria-current="true"`) as links, then "+ Ny lista" link to `{ search: newListSearch }`.

- [ ] **Step 1: Failing tests.**
  - `HouseholdLayout.test.tsx`: replace burger/sidebar assertions with `it('renders the page and the bottom bar')` (`getByRole('navigation', { name: 'Huvudmeny' })` present; `queryByRole('button', { name: 'Öppna meny' })` null). Keep the household 404/error/last-household tests.
  - `AccountCard.test.tsx`: `it('shows the household switcher and signs out')` — the household name button opens a menu listing both households (two-household fixture); `getByRole('button', { name: 'Logga ut' })` calls the fake auth `signOut`; the signed-in display name is shown.
  - `GroceryListSwitcher.test.tsx`: `it('lists every list and links to a new one')` — open the trigger (name = current list's name), menu items link to each list's path, current has `aria-current="true"`, "+ Ny lista" link has `search` `newListSearch`.
- [ ] **Step 2:** Run them → FAIL.
- [ ] **Step 3: Implement.**
  - `HouseholdLayout`: keep loading/error/404 handling; render `<div className="mx-auto min-h-dvh max-w-md pb-[var(--bottom-nav-h)]"><main className="px-5 pt-7 pb-6"><Outlet /></main><BottomNav householdId={household.id} /></div>` inside the context provider.
  - `AccountCard`: white `rounded-[20px]` card: `HouseholdSwitcher`, the user's display name or email, a "Logga ut" outline button calling `signOut`.
  - `SettingsPage`: `<AccountCard />` first.
  - `GroceryListPage`: replace the `<h1>{list.name}</h1>` with `<GroceryListSwitcher …>` (it renders the `h1`), keep `GroceryListMenu` beside it.
  - `MonthPage`: the fixed bottom container uses `bottom-[var(--bottom-nav-h)]` and drops `pb-[env(safe-area-inset-bottom)]`.
  - Delete the files listed; fix imports.
- [ ] **Step 4: e2e.** In both specs replace the burger/sidebar navigation with: click `getByRole('button', { name: 'Funktioner' })`, then `getByRole('dialog', { name: 'Funktioner' }).getByRole('link', { name: <section> })`, for both projects (drop the `isMobile` branches). Replace the two nav tests in `month.spec.ts` with one: open Funktioner on the month page → Ekonomi has `aria-current="page"`; click Inställningar in the bottom bar → URL `/installningar`, sheet hidden.
- [ ] **Step 5:** `npm test`, `npm run e2e` → PASS.
- [ ] **Step 6: Commit** `feat(nav): phone shell replaces sidebar and burger menu`.

---

### Task 4: Home

**Files:**
- Create: `src/features/settlement/domain/equalLeftOver.ts` (+ test)
- Create: `src/features/settlement/components/SettlementSummaryCard.tsx` (+ test)
- Modify: `src/features/grocery-lists/lastGroceryList.ts` (+ test), `src/features/grocery-lists/GroceryListsHome.tsx`
- Create: `src/features/home/HomePage.tsx` (+ `HomePage.test.tsx`), `src/features/home/components/HomeHeader.tsx`, `GroceryCard.tsx`, `FoodAccountCard.tsx`
- Modify: `src/app/router.tsx`, `src/features/households/HouseholdLayout.test.tsx` (index route), `e2e/month.spec.ts` (landing test)

**Interfaces:**
- Produces:
  - `equalLeftOver(settlement: SettlementResponse): number | null` — first member's `leftOverAfterTransfers`, `null` with no members.
  - `pickDefaultList<T extends { id: string }>(lists: readonly T[], lastId: string | null): T | undefined` — the list with `lastId`, else `lists[0]`.
  - `SettlementSummaryCard({ settlement, memberNames, monthName, to }: { settlement: SettlementResponse; memberNames: Map<string, string>; monthName: string; to?: string })` — navy `bg-hero` card; renders as a `Link` when `to` is set.
  - `HomePage()` (route element).

- [ ] **Step 1: Failing unit tests.**
  - `equalLeftOver`: returns `13760` for a settlement whose members all have `leftOverAfterTransfers: 13760`; `null` for `members: []`.
  - `pickDefaultList`: `[{id:'a'},{id:'b'}]` with `'b'` → `b`; with `'gone'` → `a`; `[]` → `undefined`.
  - `SettlementSummaryCard`: shows `Alla behåller i december` and `formatSek(13760)`; one row per transfer `Mira → Alex` with its amount; `Till matkontot per person` with `formatSek(foodSharePerMember)`; with `transfers: []` shows `Alla är jämnt`.
  - `HomePage.test.tsx` (MSW, `vi.setSystemTime(new Date('2026-12-05T10:00:00'))`, fixtures from `src/test/msw/fixtures`):
    - `it('shows the date, the household and its members')`: `lördag 5 december`, `h1` = household name, one avatar per member (by `title` = member name).
    - `it('summarises the current month')`: summary card links to `paths.economyMonth(id, '2026-12')`.
    - `it('says when the month is not created')`: months page empty → `December är inte skapad än` link to the same path.
    - `it('shows items left in the last used list')`: two lists, `setLastGroceryListId` = second; second has 8 items, 3 checked → `5 kvar` and `3 av 8 avbockade`, card links to that list.
    - `it('offers to create a list when there is none')`: `Ingen lista än` link to `paths.groceryLists(id)` with search `newListSearch`.
    - `it('keeps the other cards when one query fails')`: grocery lists 500 → `ErrorRetry` in the grocery card, summary card still shown.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - `GroceryListsHome` uses `pickDefaultList`.
  - `HomeHeader`: date via `new Intl.DateTimeFormat('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })`, household name `h1` (`text-[26px] font-extrabold`), overlapping 34px initial avatars from `useMembers` (tone by member index: primary, destructive, gold-dark via theme colours).
  - `HomePage`: `useMonthByYearMonth(id, currentYearMonth())`, `useMembers`, `useGroceryLists`, then `useGroceryList` for `pickDefaultList(lists, getLastGroceryListId(id))` (`useGroceryList` gains a third parameter `options: { enabled?: boolean } = {}` passed to `useQuery`; Home calls it with `listId = picked?.id ?? ''` and `enabled: picked !== undefined`). Cards: summary (or "inte skapad än" link card, or skeleton, or `ErrorRetry`), then a 2-column grid of `GroceryCard` (items left, progress bar `toBuy/total` via `partitionItems`) and `FoodAccountCard` (`formatSek(month.foodBudget)` "per månad", `formatSek(foodSharePerMember)` "var"). Each card handles its own loading/error.
  - Router: household `index` → `<HomePage />`.
- [ ] **Step 4: e2e.** `month.spec.ts` "lands on the current month" becomes "lands on Home": goto `/` → URL `/hushall/<id>`, heading = household name, summary card visible; clicking it → `/ekonomi/manad/2026-12`.
- [ ] **Step 5:** `npm test`, `npm run e2e` → PASS.
- [ ] **Step 6: Commit** `feat(home): household home screen`.

---

### Task 5: Ekonomi restyle

**Files:**
- Modify: `src/features/months/components/MonthHeader.tsx`, `src/features/months/MonthPage.tsx`, `src/features/settlement/components/SettlementView.tsx`, `src/features/entries/components/EntryList.tsx` (card styling only)
- Test: `src/features/months/MonthPage.test.tsx`, `e2e/month.spec.ts`

**Interfaces:**
- Consumes: `SettlementSummaryCard` (Task 4).

- [ ] **Step 1: Failing tests** in `MonthPage.test.tsx`:
  - `it('has one layout only')`: `getAllByRole('tabpanel')` exists and `queryAllByRole('region', { name: 'Utgifter' })` has length ≤ 1 (the desktop columns are gone).
  - `it('shows the settlement summary on the Avräkning tab')`: switch tab → `Alla behåller i december` present.
  - Existing month-switch tests stay green (links `Föregående månad` / `Nästa månad`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - `MonthHeader`: white `rounded-2xl` bar, 44px prev/next icon links (`ChevronLeft`/`ChevronRight`, same aria-labels), centred `formatYearMonthTitle(ym)` `h1` (15px extrabold), `actions` beside the bar; `children` (food budget line) under it.
  - `MonthPage`: delete the `hidden lg:grid` block and `className="lg:hidden"` on `Tabs`; tab list styled as the canvas segmented control (`bg-secondary rounded-[14px] p-1`, active `bg-card`).
  - `SettlementView`: `SettlementSummaryCard` (monthName from `monthName(month.month)`) on top, then per-member white `rounded-[20px]` cards; remove its own transfers section and food share line (now in the card).
  - `EntryList`: rows inside one white `rounded-[20px]` card, `min-h-[46px]`, divider `border-secondary`.
- [ ] **Step 4:** `e2e/month.spec.ts`: drop the `visible` helper's desktop reasoning (one layout now) if it is no longer needed; keep quick-add.
- [ ] **Step 5:** `npm test`, `npm run e2e` → PASS.
- [ ] **Step 6: Commit** `feat(economy): restyle to the new design`.

---

### Task 6: Inköpslista restyle

**Files:**
- Modify: `src/features/grocery-lists/GroceryListPage.tsx`, `components/AddItemForm.tsx`, `components/GroceryItemRow.tsx`
- Test: `src/features/grocery-lists/GroceryListPage.test.tsx`

- [ ] **Step 1: Failing test** `it('shows how many are left under the heading')`: list with 8 items, 3 checked → `5 kvar` under the `h1`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Header: switcher `h1` + `GroceryListMenu`, `N kvar` line (`text-sm text-muted-foreground`). `AddItemForm`: 48px input `rounded-[14px] bg-card` + 48px square `bg-primary` submit with `Plus` icon (keep its accessible name). Items: "Att köpa" and "Avbockat" lists each inside a white `rounded-[20px]` card; `GroceryItemRow` checkbox 22px `rounded-[7px]`, checked = `bg-primary border-primary` with white check, checked text `line-through text-muted-foreground`, rows `min-h-[50px]`.
- [ ] **Step 4:** `npm test`, `npm run e2e` → PASS (grocery spec unchanged apart from Task 3's navigation).
- [ ] **Step 5: Commit** `feat(grocery-lists): restyle to the new design`.

---

### Task 7: Inställningar restyle

**Files:**
- Modify: `src/features/households/SettingsPage.tsx`, `src/features/members/components/MembersSection.tsx`, `src/features/invitations/components/InvitationsSection.tsx`
- Test: `src/features/households/SettingsPage.test.tsx`

Styling only; behaviour is pinned by the existing `SettingsPage.test.tsx` and Task 3's AccountCard test.

- [ ] **Step 1:** Add to `SettingsPage.test.tsx` `it('has the page heading and the account card first')`: `getByRole('heading', { level: 1, name: 'Inställningar' })`; `Logga ut` appears before `Byt namn` in document order (`compareDocumentPosition`). Run → FAIL (no "Inställningar" h1 yet).
- [ ] **Step 2: Implement.** Page `h1` "Inställningar" (26px extrabold); AccountCard; household card (name + "Byt namn"); members and invitations as white `rounded-[20px]` cards with 34px initial avatars and role text; danger zone card with `text-destructive` heading.
  The household name moves from the `h1` to the household card's `h2`; update existing tests that looked for it as `h1`.
- [ ] **Step 3:** `npm test`, `npm run typecheck`, `npm run lint` → PASS.
- [ ] **Step 4: Commit** `feat(settings): restyle to the new design`.
