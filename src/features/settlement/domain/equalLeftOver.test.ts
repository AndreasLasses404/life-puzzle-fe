import { describe, expect, it } from 'vitest'
import type { SettlementResponse } from '@/shared/api/types'
import { equalLeftOver } from './equalLeftOver'

const member = (memberId: string, leftOverAfterTransfers: number) => ({
  memberId,
  name: memberId,
  totalIncome: 0,
  totalExpenses: 0,
  foodAccountTransfer: 0,
  leftOver: 0,
  leftOverAfterTransfers,
})

const settlement = (members: SettlementResponse['members']): SettlementResponse => ({
  foodSharePerMember: 3000,
  members,
  transfers: [],
})

describe('equalLeftOver', () => {
  it('is what every member keeps after the transfers', () => {
    expect(equalLeftOver(settlement([member('a', 13760), member('b', 13760)]))).toBe(13760)
  })

  it('evens out cent rounding between members', () => {
    expect(equalLeftOver(settlement([member('a', 100.01), member('b', 99.99)]))).toBe(100)
  })

  it('is null without members', () => {
    expect(equalLeftOver(settlement([]))).toBeNull()
  })
})
