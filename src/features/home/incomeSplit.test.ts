import { describe, expect, it } from 'vitest'
import { incomeSplit, type MemberSettlement } from './incomeSplit'

const member = (over: Partial<MemberSettlement>): MemberSettlement => ({
  memberId: '11111111-1111-4111-8111-111111111111',
  name: 'Erik',
  totalIncome: 42000,
  totalExpenses: 12900,
  foodAccountTransfer: 4000,
  leftOver: 25100,
  leftOverAfterTransfers: 25100,
  ...over,
})

describe('incomeSplit', () => {
  it('gives amounts, individually rounded percentages and bar fractions in order', () => {
    const parts = incomeSplit(member({}))!
    expect(parts.map((p) => p.key)).toEqual(['expenses', 'food', 'left'])
    expect(parts.map((p) => p.amount)).toEqual([12900, 4000, 25100])
    expect(parts.map((p) => p.percent)).toEqual([31, 10, 60])
    expect(parts[0].barFraction).toBeCloseTo(12900 / 42000)
    expect(parts.reduce((s, p) => s + p.barFraction, 0)).toBeCloseTo(1)
  })

  it('keeps a negative leftover as a negative amount and percentage, and leaves it out of the bar', () => {
    const parts = incomeSplit(
      member({
        totalIncome: 10000,
        totalExpenses: 9000,
        foodAccountTransfer: 3000,
        leftOver: -2000,
      }),
    )!
    const left = parts[2]
    expect(left.amount).toBe(-2000)
    expect(left.percent).toBe(-20)
    expect(left.barFraction).toBe(0)
    expect(parts[0].barFraction).toBeCloseTo(0.75)
    expect(parts[1].barFraction).toBeCloseTo(0.25)
  })

  it('draws no bar when nothing is non-negative', () => {
    const parts = incomeSplit(
      member({ totalIncome: 100, totalExpenses: 0, foodAccountTransfer: 0, leftOver: -5 }),
    )!
    expect(parts.map((p) => p.barFraction)).toEqual([0, 0, 0])
  })

  it('returns null for zero or negative income', () => {
    expect(incomeSplit(member({ totalIncome: 0 }))).toBeNull()
    expect(incomeSplit(member({ totalIncome: -100 }))).toBeNull()
  })
})
