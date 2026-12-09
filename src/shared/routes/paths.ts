import { toRouteParam, type YearMonth } from '@/shared/domain/yearMonth'

/** Single source of truth for in-app URLs. Route definitions live in `app/router.tsx`. */
const household = (householdId: string) => `/hushall/${householdId}`
const economy = (householdId: string) => `${household(householdId)}/ekonomi`
const groceryLists = (householdId: string) => `${household(householdId)}/inkopslistor`

const schedule = (householdId: string) => `${household(householdId)}/schema`

export const paths = {
  /** Household home: redirects to the default section. */
  household,
  settings: (householdId: string) => `${household(householdId)}/installningar`,
  /** Economy section root: redirects to the current month. */
  economy,
  economyMonth: (householdId: string, ym: YearMonth | string) =>
    `${economy(householdId)}/manad/${typeof ym === 'string' ? ym : toRouteParam(ym)}`,
  /** Grocery lists section root: redirects to the last used or newest list. */
  groceryLists,
  groceryList: (householdId: string, listId: string) => `${groceryLists(householdId)}/${listId}`,
  /** Schedule section; the shown date and view are the `datum` and `vy` search params. */
  schedule,
  /** Pantry (Skafferi) section. */
  pantry: (householdId: string) => `${household(householdId)}/skafferi`,
}
