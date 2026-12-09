import { describe, expect, it } from 'vitest'
import { paths } from './paths'

describe('paths', () => {
  it('builds household-scoped URLs', () => {
    expect(paths.household('h1')).toBe('/hushall/h1')
    expect(paths.settings('h1')).toBe('/hushall/h1/installningar')
    expect(paths.economy('h1')).toBe('/hushall/h1/ekonomi')
  })

  it('builds economy month URLs from a YearMonth or a route param', () => {
    expect(paths.economyMonth('h1', { year: 2026, month: 3 })).toBe(
      '/hushall/h1/ekonomi/manad/2026-03',
    )
    expect(paths.economyMonth('h1', '2026-12')).toBe('/hushall/h1/ekonomi/manad/2026-12')
  })

  it('builds grocery list URLs', () => {
    expect(paths.groceryLists('h1')).toBe('/hushall/h1/inkopslistor')
    expect(paths.groceryList('h1', 'l1')).toBe('/hushall/h1/inkopslistor/l1')
  })

  it('builds the schedule URL', () => {
    expect(paths.schedule('h1')).toBe('/hushall/h1/schema')
  })

  it('builds the pantry URL', () => {
    expect(paths.pantry('h1')).toBe('/hushall/h1/skafferi')
  })
})
