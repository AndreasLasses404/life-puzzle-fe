import { describe, expect, it } from 'vitest'
import {
  NO_CATEGORY_OPTION,
  categoryNames,
  categoryOption,
  categoryStatus,
  checkNewCategory,
  optionCategory,
} from './groceryCategory'

describe('groceryCategory', () => {
  it('orders category names by their stored position', () => {
    expect(
      categoryNames([
        { name: 'Mejeri', position: 1 },
        { name: 'Frukt', position: 0 },
        { name: 'Bröd', position: 2 },
      ]),
    ).toEqual(['Frukt', 'Mejeri', 'Bröd'])
  })

  describe('checkNewCategory', () => {
    it('trims the name to add', () => {
      expect(checkNewCategory(['Mejeri'], '  Frukt & grönt ')).toEqual({
        kind: 'ok',
        name: 'Frukt & grönt',
      })
    })

    it('rejects a blank name', () => {
      expect(checkNewCategory([], '')).toEqual({ kind: 'blank' })
      expect(checkNewCategory([], '   ')).toEqual({ kind: 'blank' })
    })

    it('rejects a name already on the list, ignoring case and surrounding spaces', () => {
      expect(checkNewCategory(['Mejeri'], 'mejeri')).toEqual({ kind: 'duplicate' })
      expect(checkNewCategory(['Öl & vin'], ' ÖL & VIN ')).toEqual({ kind: 'duplicate' })
    })
  })

  it('describes a category by its items', () => {
    expect(categoryStatus([])).toBe('Tom')
    expect(categoryStatus([{ isChecked: false }, { isChecked: true }, { isChecked: false }])).toBe(
      '2 kvar',
    )
    expect(categoryStatus([{ isChecked: true }, { isChecked: true }])).toBe('Allt klart')
  })

  it('maps option values to categories without confusing "none" with no category', () => {
    expect(optionCategory(NO_CATEGORY_OPTION)).toBeNull()
    expect(optionCategory(categoryOption('none'))).toBe('none')
    expect(optionCategory(categoryOption('Mejeri'))).toBe('Mejeri')
    expect(optionCategory('')).toBeUndefined()
    expect(optionCategory(undefined)).toBeUndefined()
    expect(categoryOption('none')).not.toBe(NO_CATEGORY_OPTION)
  })
})
