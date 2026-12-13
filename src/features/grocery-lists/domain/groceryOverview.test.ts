import { describe, expect, it } from 'vitest'
import {
  activeLists,
  completedByText,
  doneListsByMonth,
  formatListDate,
  formatMonthHeading,
  lastDoneList,
  progressFraction,
  shopperText,
} from './groceryOverview'

const list = (
  id: string,
  createdAtUtc: string,
  overrides: Partial<Parameters<typeof activeLists>[0][number]> = {},
) => ({
  id,
  status: 'Active' as const,
  createdAtUtc,
  completedAtUtc: null,
  shopperMemberId: null,
  ...overrides,
})

const done = (id: string, completedAtUtc: string) =>
  list(id, '2026-01-01T12:00:00Z', { status: 'Done', completedAtUtc })

describe('groceryOverview', () => {
  it('formats dates in sv-SE short form and capitalised months', () => {
    expect(formatListDate('2026-12-05T12:00:00Z')).toBe('lör 5 dec')
    expect(formatMonthHeading('2026-12-05T12:00:00Z')).toBe('December 2026')
  })

  it('lists active lists newest first and leaves done ones out', () => {
    const lists = [
      list('a', '2026-12-01T12:00:00Z'),
      done('d', '2026-12-02T12:00:00Z'),
      list('b', '2026-12-03T12:00:00Z'),
    ]
    expect(activeLists(lists).map((l) => l.id)).toEqual(['b', 'a'])
  })

  it('groups done lists by month of completion, newest first', () => {
    const groups = doneListsByMonth([
      done('nov', '2026-11-10T12:00:00Z'),
      list('active', '2026-12-09T12:00:00Z'),
      done('dec1', '2026-12-02T12:00:00Z'),
      done('dec2', '2026-12-08T12:00:00Z'),
    ])
    expect(groups.map((g) => [g.heading, g.lists.map((l) => l.id)])).toEqual([
      ['December 2026', ['dec2', 'dec1']],
      ['November 2026', ['nov']],
    ])
  })

  it('finds the most recently completed list, falling back to creation', () => {
    expect(lastDoneList([list('a', '2026-12-01T12:00:00Z')])).toBeUndefined()
    expect(lastDoneList([])).toBeUndefined()
    const lists = [
      done('old', '2026-11-10T12:00:00Z'),
      list('active', '2026-12-09T12:00:00Z'),
      done('new', '2026-12-08T12:00:00Z'),
      // No completion date: created 2026-12-07.
      list('legacy', '2026-12-07T12:00:00Z', { status: 'Done' }),
    ]
    expect(lastDoneList(lists)?.id).toBe('new')
    expect(lastDoneList(lists.filter((l) => l.id !== 'new'))?.id).toBe('legacy')
  })

  it('computes progress, 0 for an empty list', () => {
    expect(progressFraction(1, 4)).toBe(0.25)
    expect(progressFraction(0, 0)).toBe(0)
  })

  it('names the shopper or says not started', () => {
    const members = [{ id: 'm1', name: 'Anna' }]
    expect(shopperText('m1', members)).toBe('Anna handlar')
    expect(shopperText('unknown', members)).toBe('Inte påbörjad')
    expect(shopperText(null, members)).toBe('Inte påbörjad')
    expect(shopperText('m1', undefined)).toBe('Inte påbörjad')
  })

  it('names who completed, falling back to Klar', () => {
    const members = [{ id: 'm1', name: 'Anna' }]
    expect(completedByText('m1', members)).toBe('Klar av Anna')
    expect(completedByText('gone', members)).toBe('Klar')
    expect(completedByText(null, members)).toBe('Klar')
  })
})
