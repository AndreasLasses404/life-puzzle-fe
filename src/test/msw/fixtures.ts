import type {
  HouseholdResponse,
  MemberResponse,
  MonthDetailResponse,
  MonthEntryResponse,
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
  invitation: '66666666-6666-4666-8666-666666666661',
} as const

const createdAtUtc = '2026-11-01T08:00:00Z'

export const household = {
  id: ids.household,
  name: 'Hemma',
  role: 'Owner',
  createdAtUtc,
  updatedAtUtc: null,
} satisfies HouseholdResponse

export const ownerMember = {
  id: ids.erik,
  householdId: ids.household,
  name: 'Erik',
  role: 'Owner',
  isLinked: true,
  createdAtUtc,
  updatedAtUtc: null,
} satisfies MemberResponse

export const partnerMember = {
  id: ids.anna,
  householdId: ids.household,
  name: 'Anna',
  role: 'Member',
  isLinked: true,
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
