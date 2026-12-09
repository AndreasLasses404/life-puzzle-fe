import { describe, expect, it } from 'vitest'
import { GROCERY_CATEGORIES, categoryLabel, parseGroceryCategory } from './groceryCategory'

describe('groceryCategory', () => {
  it('lists the categories in store order with Swedish labels', () => {
    expect(GROCERY_CATEGORIES.map((c) => [c.value, c.label])).toEqual([
      ['Produce', 'Frukt & grönt'],
      ['Bakery', 'Bröd'],
      ['MeatAndFish', 'Kött & fisk'],
      ['Dairy', 'Mejeri'],
      ['Frozen', 'Fryst'],
      ['DryGoods', 'Skafferi'],
      ['Snacks', 'Godis & snacks'],
      ['Drinks', 'Dryck'],
      ['Household', 'Hushåll'],
      ['Other', 'Övrigt'],
    ])
    expect(categoryLabel('DryGoods')).toBe('Skafferi')
  })

  it('matches API values to known categories ignoring case', () => {
    expect(parseGroceryCategory('drygoods')).toBe('DryGoods')
    expect(parseGroceryCategory('MEATANDFISH')).toBe('MeatAndFish')
    expect(parseGroceryCategory('Dairy')).toBe('Dairy')
  })

  it('returns null for none and unknown values', () => {
    expect(parseGroceryCategory(null)).toBeNull()
    expect(parseGroceryCategory(undefined)).toBeNull()
    expect(parseGroceryCategory('')).toBeNull()
    expect(parseGroceryCategory('Pets')).toBeNull()
    expect(parseGroceryCategory('3')).toBeNull()
  })
})
