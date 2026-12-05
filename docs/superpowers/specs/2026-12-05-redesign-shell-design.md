# Redesign, part 1: theme, navigation shell, Home and restyled screens — design

Date: 2026-12-05 · Status: draft for approval

## Intent

The app has a new visual design, a Design canvas ("Family organizing app prototype",
https://claude.ai/artifact/CmNXBQ4KGACESYAyE8S2Fu) with six phone screens: Home, Budget, Grocery list,
Pantry, Schedule and Settings. The backend is building the parts that need new data in this order:
caller's `memberId` → copy month + month status → pantry → schedule. This part builds everything in the
design that works with the API as it is today, so the frontend is ready when each backend piece lands.

The app is a PWA used on phones. It is phone-only from now on: no desktop layout.

## Goals

- The design's look everywhere: cream ground, navy ink and accents, terracotta and gold accents,
  Plus Jakarta Sans, large rounded white cards.
- The design's navigation: a bottom bar (Hem, centre button, Inställningar). The centre button opens a
  sheet listing the household's features.
- A Home screen (new) built from data that exists today.
- Ekonomi (the design's "Budget"), Inköpslista and Inställningar restyled to the design, keeping
  their current behaviour and data.
- Each step ships on its own; the app works after every step.

## Non-goals (later parts, each after its backend lands)

- Anything that needs to know who "you" are: "Hej Alex", "Du behåller…", "Dina pengar", "Mira skickar dig…",
  the income breakdown "Vart din inkomst tar vägen". Comes with `memberId`.
- "+ Ny månad" (copy month) and the month status label (Avräknad / Öppen / Ny).
- Pantry and Schedule screens, and the Home cards and "Behöver åtgärd" rows that come from them.
- Grocery features the backend doesn't have: aisles, "Mira handlar" presence, pantry suggestions.
- A single shared grocery list. The app keeps its multiple lists.
- Dark mode.

## Anti-goals

- A desktop layout that is broken rather than simply narrow.
- Colours hard-coded per component. The palette lives in one place, the theme variables.
- Lost functionality: every action reachable today (switch household, sign out, switch month, switch and
  create grocery lists, add entries, food budget, month menu) stays reachable.
- The fixed bottom bar covering content or the page's own pinned controls.

## Constraints

- Text stays Swedish. The canvas is in English; its words are translated, not copied.
- Existing stack only: Tailwind 4 + shadcn components in `src/shared/ui`, lucide icons, vaul drawer.
  No new npm packages.
- Existing routes keep their URLs (`/hushall/:id/ekonomi/...`, `/inkopslistor/...`, `/installningar`).

## Approaches

1. **Theme first, then shell, then one screen at a time (chosen).** Map the design's palette, radius and
   font onto the existing shadcn theme variables, so every shared component changes at once. Then replace
   the layout. Then restyle screens one by one, keeping their hooks and tests.
2. Rebuild each screen from the canvas markup. Most faithful, but rewrites tested components and
   hard-codes colours, against keeping the palette in one place.
3. Theme only now. Lowest risk, but leaves the biggest visible change, navigation, for later.

## Design

### Step 1: theme

- `src/index.css` `:root` variables take the design's palette:

  | Variable | Design colour |
  |---|---|
  | `--background` | `#F8F1EC` (cream) |
  | `--foreground` | `#1E2F5C` (navy ink) |
  | `--card`, `--popover` | `#FFFFFF` |
  | `--primary` | `#2B4A8B` (blue), foreground white |
  | `--secondary`, `--muted`, `--accent` | `#F0E4DE` (warm tint) |
  | `--muted-foreground` | `#5E6378` |
  | `--border`, `--input` | `#E3D3CC` |
  | `--destructive` | `#A8564F` (terracotta) |
  | `--ring` | `#2B4A8B` |
  | `--radius` | about 1rem; cards use `rounded-[20px]` via a `card` radius |

  Extra design tokens, added the same way (variable + `@theme inline` colour): `--hero` `#1E2F5C`
  (dark summary card) with `--hero-muted` `#C9D2EA` and `--hero-inset` `#2B3F75`, `--gold` `#E6BE74`,
  `--warn` `#FBEBC8` / `--warn-foreground` `#5C4210`, `--danger-soft` `#F4E3DF`.
- Font: Plus Jakarta Sans (400–800), **self-hosted** as woff2 files in `public/fonts/` with `@font-face`
  in `index.css`, so the installed app works offline. Set as the Tailwind `--font-sans`.
- `public/manifest.webmanifest`: `background_color` `#F8F1EC`, `theme_color` `#F8F1EC` (status bar matches
  the page); the `<meta name="theme-color">` in `index.html` too, if present.
- Remove the unused `.dark` variant block (no dark mode).

### Step 2: navigation shell

- `HouseholdLayout` becomes one phone column: `max-w-md mx-auto` (centred, cream either side on wider
  screens), the page content, and a fixed **bottom bar** at the bottom of that column with the safe-area
  inset (`pb-[env(safe-area-inset-bottom)]`).
- Bottom bar, three items, design layout:
  - **Hem** → `paths.household(id)` (new Home, step 3), `aria-current="page"` when on it.
  - **Centre button**: a raised round button (navy, 52px) that opens the **features sheet**. It shows the
    current feature's name under it when you are inside a feature (Ekonomi / Inköpslista), as in the
    design. `aria-label="Funktioner"`, `aria-expanded`, `aria-haspopup="dialog"`.
  - **Inställningar** → `paths.settings(id)`.
- **Features sheet**: a bottom `Drawer` (vaul, existing `drawer.tsx`), title "Funktioner". Built from the
  existing `householdSections` registry, so adding Skafferi/Schema later is one entry:
  - Section "Ditt hushåll": one large row per live section (icon tile, name, one-line subtitle, chevron).
    The current section has a blue outline and "Öppen nu".
  - Section "Kommer snart": dashed tiles for Skafferi, Schema, Matsedel, Sysslor. Not links.
  - `HouseholdSection` gains `subtitle` (static Swedish text for now; live summaries come later) and a
    tile colour pair. `SubNav` is removed from the registry (see below).
  - Closes on link click (keep `MobileNavDrawer`'s behaviour).
- Removed: `MobileNavDrawer`, the `lg:` sidebar, the top header with `HouseholdSwitcher` and `UserMenu`.
- Where the removed parts go:
  - Month switching → the month stepper on the Ekonomi page (step 4). `MonthSidebarList` is deleted.
  - Grocery list switching → the grocery page (step 5). `GroceryListsNav` moves from the nav into the
    page.
  - Household switcher and sign-out → top of Inställningar (step 6).
- Pages that pin controls to the bottom (Ekonomi's add button and transfer strip) sit above the bottom
  bar: the shell exposes the bar's height as a CSS variable (`--bottom-nav-h`) and those controls use
  `bottom-[var(--bottom-nav-h)]`.

### Step 3: Home

- Route: the household index (`/hushall/:id`) renders `HomePage` instead of redirecting to Ekonomi.
  `paths.household` already points there. Anything that relied on the redirect (e.g. `HomeRedirect`,
  sign-in landing) lands on Home, which is intended.
- Content, top to bottom, all from existing queries (current month via `useMonthByYearMonth`, members,
  grocery lists):
  1. Header: today's date (Swedish, e.g. "lördag 5 december") and the household name as the heading;
     member initials as overlapping avatars. (Becomes "Hej Alex" with `memberId`.)
  2. **Summary card** (navy hero, link to the current month): "Alla behåller i december", the equal
     left-over amount (`leftOverAfterTransfers`, which settlement makes the same for every member; take the
     first member's), then each transfer as "Mira → Alex 3 485 kr" and "Till matkontot 3 000 kr per
     person". If the month doesn't exist: "December är inte skapad än" with a link to create it.
  3. **Two small cards** in a grid: Inköpslista (items left in the last used / newest list, a progress bar
     of ticked/total, link to it) and Matkonto (food budget per month, per person).
     `GroceryListResponse` has no item counts, so the card loads that one list's items with the existing
     items query (which also warms the cache for opening it). The card is not live: the SignalR
     connection stays in `GroceryListsLayout`, and the card refreshes on focus/remount like other queries.
     No household with no lists: the card says "Ingen lista än" and links to creating one.
  4. "Behöver åtgärd" is left out until pantry exists (the only rows today would be transfers, already in
     the summary card).
- Loading: skeleton cards. Errors: `ErrorRetry` per card, so one failing query doesn't blank the page.

### Step 4: Ekonomi restyle

- `MonthHeader` becomes the design's stepper card: white rounded bar with ‹ month › and the `MonthMenu`
  beside it. Prev/next stay links (URL per month). The month status line is reserved for later.
- The settlement content gets the design's look: a navy hero card with "Alla behåller", transfers, and
  food share (same component idea as Home's summary card; extract one `SettlementSummaryCard` used by
  both). Per-member breakdown stays as white cards.
- Tabs (Utgifter / Inkomster / Avräkning), entry lists, entry sheet, food budget sheet: same behaviour,
  restyled by the theme, cards for lists.
- The desktop three-column layout (`lg:grid`) is removed; the tabbed phone layout is the only one.
- Add button and `TransferStrip` sit above the bottom bar.

### Step 5: Inköpslista restyle

- Page header: list name as heading, "N kvar" under it, and a list switcher (the current
  `GroceryListsNav` content as a dropdown or a sheet from the heading) plus "Ny lista".
- Add form: the design's input + square blue add button.
- Items: one white card, rows with the design's rounded checkboxes, ticked rows struck through and muted.
  Existing optimistic ticking and live updates unchanged.

### Step 6: Inställningar restyle

- Top: household switcher (existing `HouseholdSwitcher`) and the user row with sign-out (existing
  `UserMenu` content), in a white card.
- Then the existing sections as white cards: household name/rename, members, invitations, danger zone.

## Tests

- Update unit tests that assert on the removed nav (`HouseholdLayout.test.tsx`,
  `GroceryListsNav.test.tsx`, `MonthPage.test.tsx`, `GroceryListPage.test.tsx`) to the new bottom bar
  and sheet.
- New tests: bottom bar (links, current item, sheet opens/closes, closes on link click, coming-soon tiles
  aren't links), Home (summary card with and without a month, grocery card counts, per-card errors).
- e2e: `month.spec.ts` and `grocery-lists.spec.ts` open the features sheet instead of "Öppna meny".
- Run typecheck, lint, unit tests and e2e after each step.

## Calls made in writing this (not discussed)

- Bottom bar labels Hem / Inställningar; features sheet title "Funktioner"; Skafferi and Schema shown as
  "Kommer snart" until built (the canvas shows them live).
- Font self-hosted, not from Google Fonts, for offline use in the installed app.
- Sheet subtitles are static text for now; the canvas's live summaries come later.
- No search field in the features sheet (two live features; add when the list grows).
- Home's heading is the household name until `memberId` gives "Hej <namn>".
- The Ekonomi desktop three-column layout is removed (phone-only).

## Left to the builder

- Exact Tailwind classes, spacing and shades within the palette above.
- Whether the list switcher on Inköpslista is a dropdown or a sheet.
- How Home picks the "current" grocery list (reuse `getLastGroceryListId`, else newest).
- File placement of `HomePage` (suggest `src/features/home/`).
