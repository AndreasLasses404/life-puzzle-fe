import type {
  GroceryCategoryResponse,
  GroceryItemResponse,
  GroceryListDetailResponse,
  GroceryListResponse,
  HouseholdResponse,
  MemberResponse,
  MonthDetailResponse,
  MonthEntryResponse,
  PantryItemResponse,
  ScheduleEventResponse,
} from '@/shared/api/types'

export const API_BASE_URL = 'http://api.test'

export const ids = {
  household: '11111111-1111-4111-8111-111111111111',
  erik: '22222222-2222-4222-8222-222222222221',
  anna: '22222222-2222-4222-8222-222222222222',
  monthDec2026: '33333333-3333-4333-8333-333333333333',
  salaryErik: '44444444-4444-4444-8444-444444444441',
  salaryAnna: '44444444-4444-4444-8444-444444444442',
  rentErik: '55555555-5555-4555-8555-555555555551',
  electricityAnna: '55555555-5555-4555-8555-555555555552',
  insuranceErik: '55555555-5555-4555-8555-555555555553',
  liv: '22222222-2222-4222-8222-222222222223',
  mio: '22222222-2222-4222-8222-222222222224',
  invitation: '66666666-6666-4666-8666-666666666661',
  groceryListIca: '88888888-8888-4888-8888-888888888881',
  groceryListSystemet: '88888888-8888-4888-8888-888888888882',
  groceryItemMilk: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  groceryItemBread: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  pantryMilk: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  pantryPeas: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
  pantryPasta: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
  pantrySalt: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4',
  pantryYogurt: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5',
} as const

const createdAtUtc = '2026-11-01T08:00:00Z'

export const household = {
  id: ids.household,
  name: 'Hemma',
  role: 'Owner',
  memberId: ids.erik,
  currency: 'SEK',
  createdAtUtc,
  updatedAtUtc: null,
} satisfies HouseholdResponse

export const ownerMember = {
  id: ids.erik,
  householdId: ids.household,
  name: 'Erik',
  role: 'Owner',
  isLinked: true,
  kind: 'Adult',
  createdAtUtc,
  updatedAtUtc: null,
} satisfies MemberResponse

export const partnerMember = {
  id: ids.anna,
  householdId: ids.household,
  name: 'Anna',
  role: 'Member',
  isLinked: true,
  kind: 'Adult',
  createdAtUtc,
  updatedAtUtc: null,
} satisfies MemberResponse

/** A child member: not preselected when a month is created without an earlier month. */
export const childMember = {
  id: ids.mio,
  householdId: ids.household,
  name: 'Mio',
  role: 'Member',
  isLinked: false,
  kind: 'Child',
  createdAtUtc,
  updatedAtUtc: null,
} satisfies MemberResponse

function entry(
  id: string,
  memberId: string,
  description: string,
  amount: number,
  createdAtUtc: string,
): MonthEntryResponse {
  return {
    id,
    monthId: ids.monthDec2026,
    memberId,
    description,
    amount,
    createdAtUtc,
    updatedAtUtc: null,
  }
}

export const monthDec2026 = {
  id: ids.monthDec2026,
  householdId: ids.household,
  year: 2026,
  month: 12,
  foodBudget: 8000,
  participantIds: [ids.erik, ids.anna],
  status: 'Open',
  settledAtUtc: null,
  copiedFromMonthId: null,
  incomes: [
    entry(ids.salaryErik, ids.erik, 'Lön', 42000, '2026-12-01T08:00:00Z'),
    entry(ids.salaryAnna, ids.anna, 'Lön', 35000, '2026-12-01T09:00:00Z'),
  ],
  expenses: [
    entry(ids.rentErik, ids.erik, 'Hyra', 12000, '2026-12-01T10:00:00Z'),
    entry(ids.electricityAnna, ids.anna, 'El', 1240, '2026-12-01T11:00:00Z'),
    entry(ids.insuranceErik, ids.erik, 'Försäkring', 900, '2026-12-01T12:00:00Z'),
  ],
  settlement: {
    foodSharePerMember: 4000,
    members: [
      {
        memberId: ids.erik,
        name: 'Erik',
        totalIncome: 42000,
        totalExpenses: 12900,
        foodAccountTransfer: 4000,
        leftOver: 25100,
        leftOverAfterTransfers: 26340,
      },
      {
        memberId: ids.anna,
        name: 'Anna',
        totalIncome: 35000,
        totalExpenses: 1240,
        foodAccountTransfer: 4000,
        leftOver: 29760,
        leftOverAfterTransfers: 28520,
      },
    ],
    transfers: [{ fromMemberId: ids.anna, toMemberId: ids.erik, amount: 1240 }],
  },
  createdAtUtc: '2026-12-01T08:00:00Z',
  updatedAtUtc: null,
} satisfies MonthDetailResponse

export const groceryListIca = {
  id: ids.groceryListIca,
  householdId: ids.household,
  name: 'ICA',
  createdAtUtc: '2026-12-02T08:00:00Z',
  updatedAtUtc: null,
  status: 'Active',
  completedAtUtc: null,
  completedByMemberId: null,
  itemCount: 2,
  checkedItemCount: 1,
} satisfies GroceryListResponse

export const groceryListSystemet = {
  id: ids.groceryListSystemet,
  householdId: ids.household,
  name: 'Systemet',
  createdAtUtc: '2026-12-01T08:00:00Z',
  updatedAtUtc: null,
  status: 'Active',
  completedAtUtc: null,
  completedByMemberId: null,
  itemCount: 0,
  checkedItemCount: 0,
} satisfies GroceryListResponse

export const groceryItemMilk = {
  id: ids.groceryItemMilk,
  groceryListId: ids.groceryListIca,
  name: 'Mjölk',
  quantity: '2 l',
  isChecked: false,
  position: 0,
  createdAtUtc: '2026-12-02T09:00:00Z',
  updatedAtUtc: null,
} satisfies GroceryItemResponse

export const groceryItemBread = {
  id: ids.groceryItemBread,
  groceryListId: ids.groceryListIca,
  name: 'Bröd',
  quantity: null,
  isChecked: true,
  position: 1,
  createdAtUtc: '2026-12-02T09:05:00Z',
  updatedAtUtc: '2026-12-02T10:00:00Z',
} satisfies GroceryItemResponse

/** The detail of a list: the list's own fields (the detail has no counts) with its categories and items. */
export function detailOf(
  list: GroceryListResponse,
  items: GroceryItemResponse[],
  categories: GroceryCategoryResponse[] = [],
): GroceryListDetailResponse {
  return {
    id: list.id,
    householdId: list.householdId,
    name: list.name,
    shopperMemberId: list.shopperMemberId,
    status: list.status,
    completedAtUtc: list.completedAtUtc,
    completedByMemberId: list.completedByMemberId,
    createdAtUtc: list.createdAtUtc,
    updatedAtUtc: list.updatedAtUtc,
    categories,
    items,
  }
}

/** ICA with Mjölk (to buy) and Bröd (ticked). */
export const groceryListIcaDetail = detailOf(groceryListIca, [groceryItemMilk, groceryItemBread])

/** December 2026, settled at midday on 5 December (not near midnight, so the date is time-zone proof). */
export const monthDec2026Settled = {
  ...monthDec2026,
  status: 'Settled',
  settledAtUtc: '2026-12-05T12:00:00Z',
} satisfies MonthDetailResponse

function pantryItem(
  id: string,
  name: string,
  overrides: Partial<PantryItemResponse> = {},
): PantryItemResponse {
  return {
    id,
    householdId: ids.household,
    name,
    quantity: 1,
    unit: null,
    storagePlace: null,
    frozenOn: null,
    bestBefore: null,
    daysUntilExpiry: null,
    isExpiringSoon: false,
    lowStockThreshold: null,
    isLowStock: false,
    createdAtUtc: '2026-12-01T08:00:00Z',
    updatedAtUtc: null,
    ...overrides,
  }
}

/** Expires in 2 days. */
export const pantryMilk = pantryItem(ids.pantryMilk, 'Mjölk', {
  quantity: 2,
  unit: 'l',
  storagePlace: 'Fridge',
  bestBefore: '2026-12-07',
  daysUntilExpiry: 2,
  isExpiringSoon: true,
})

/** Running low. */
export const pantryPeas = pantryItem(ids.pantryPeas, 'Ärtor', {
  quantity: 1,
  unit: 'kg',
  storagePlace: 'Freezer',
  frozenOn: '2026-11-20',
  lowStockThreshold: 2,
  isLowStock: true,
})

export const pantryPasta = pantryItem(ids.pantryPasta, 'Pasta', {
  quantity: 4,
  unit: 'st',
  storagePlace: 'Cupboard',
})

/** No storage place. */
export const pantrySalt = pantryItem(ids.pantrySalt, 'Salt', { quantity: 1 })

/** Best before yesterday. */
export const pantryYogurt = pantryItem(ids.pantryYogurt, 'Yoghurt', {
  quantity: 0,
  storagePlace: 'Fridge',
  bestBefore: '2026-12-04',
  daysUntilExpiry: -1,
  isExpiringSoon: true,
})
const scheduleEvent = (
  id: string,
  title: string,
  memberId: string | null,
  start: string,
  end: string,
  extra: Partial<ScheduleEventResponse> = {},
): ScheduleEventResponse => ({
  id,
  householdId: ids.household,
  title,
  memberId,
  createdByMemberId: ids.erik,
  start,
  end,
  isAllDay: false,
  repeatDays: [],
  repeatUntil: null,
  createdAtUtc,
  updatedAtUtc: null,
  ...extra,
})

/**
 * A week of events around Wednesday 2026-12-09: Erik's dentist, a household-wide all-day birthday,
 * Anna's lunch, and Mio's football on Mondays and Wednesdays.
 */
export const scheduleEvents = {
  dentist: scheduleEvent(
    'ffffffff-ffff-4fff-8fff-fffffffffff1',
    'Tandläkare',
    ids.erik,
    '2026-12-09T09:00:00',
    '2026-12-09T10:00:00',
  ),
  birthday: scheduleEvent(
    'ffffffff-ffff-4fff-8fff-fffffffffff2',
    'Mormors födelsedag',
    null,
    '2026-12-09T00:00:00',
    '2026-12-10T00:00:00',
    { isAllDay: true },
  ),
  lunch: scheduleEvent(
    'ffffffff-ffff-4fff-8fff-fffffffffff3',
    'Lunch med Lisa',
    ids.anna,
    '2026-12-09T12:00:00',
    '2026-12-09T13:00:00',
  ),
  football: scheduleEvent(
    'ffffffff-ffff-4fff-8fff-fffffffffff4',
    'Fotboll',
    ids.mio,
    '2026-12-07T17:00:00',
    '2026-12-07T18:30:00',
    { repeatDays: ['Monday', 'Wednesday'] },
  ),
} satisfies Record<string, ScheduleEventResponse>
