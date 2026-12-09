import { describe, expect, it } from 'vitest'
import { pantryMilk, pantryPeas } from '@/test/msw/fixtures'
import {
  emptyPantryItemValues,
  parseDecimal,
  pantryItemSchema,
  toFormValues,
  toPantryBody,
} from './pantryItemForm'

const valid = { ...emptyPantryItemValues, name: 'Mjölk', quantity: '2' }

const messages = (values: unknown) => {
  const result = pantryItemSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
}

describe('pantryItemSchema', () => {
  it('accepts a name and a quantity; everything else is optional', () => {
    expect(messages(valid)).toEqual([])
  })

  it('requires a non-blank name of at most 200 characters', () => {
    expect(messages({ ...valid, name: '  ' })).toEqual(['name: Ange ett namn'])
    expect(messages({ ...valid, name: 'x'.repeat(201) })).toEqual(['name: Högst 200 tecken'])
  })

  it('requires a quantity that is a number of at least 0', () => {
    expect(messages({ ...valid, quantity: '' })).toEqual(['quantity: Ange antal'])
    expect(messages({ ...valid, quantity: 'många' })).toEqual([
      'quantity: Ange ett tal som är 0 eller mer',
    ])
    expect(messages({ ...valid, quantity: '-1' })).toEqual([
      'quantity: Ange ett tal som är 0 eller mer',
    ])
    expect(messages({ ...valid, quantity: '0' })).toEqual([])
    expect(messages({ ...valid, quantity: '1,5' })).toEqual([])
  })

  it('accepts a low-stock threshold of at least 0, or none', () => {
    expect(messages({ ...valid, lowStockThreshold: '0' })).toEqual([])
    expect(messages({ ...valid, lowStockThreshold: '-2' })).toEqual([
      'lowStockThreshold: Ange ett tal som är 0 eller mer',
    ])
  })

  it('accepts only known storage places', () => {
    expect(messages({ ...valid, storagePlace: 'Freezer' })).toEqual([])
    expect(messages({ ...valid, storagePlace: 'Attic' })).toEqual([
      'storagePlace: Välj kyl, frys eller skåp',
    ])
  })

  it('accepts real dates only', () => {
    expect(messages({ ...valid, bestBefore: '2026-12-24', frozenOn: '2026-02-28' })).toEqual([])
    expect(messages({ ...valid, bestBefore: '2026-02-30' })).toEqual([
      'bestBefore: Ange ett giltigt datum',
    ])
    expect(messages({ ...valid, frozenOn: '24/12/2026' })).toEqual([
      'frozenOn: Ange ett giltigt datum',
    ])
  })
})

describe('parseDecimal', () => {
  it('reads dots and commas, and rejects the rest', () => {
    expect(parseDecimal(' 2 ')).toBe(2)
    expect(parseDecimal('0,25')).toBe(0.25)
    expect(parseDecimal('0.25')).toBe(0.25)
    expect(parseDecimal('1e3')).toBeNaN()
    expect(parseDecimal('')).toBeNaN()
  })
})

describe('toPantryBody', () => {
  it('sends empty optional fields as null', () => {
    expect(toPantryBody(pantryItemSchema.parse({ ...valid, name: ' Mjölk ' }))).toEqual({
      name: 'Mjölk',
      quantity: 2,
      unit: null,
      storagePlace: null,
      frozenOn: null,
      bestBefore: null,
      lowStockThreshold: null,
    })
  })

  it('maps every field', () => {
    const values = pantryItemSchema.parse({
      name: 'Ärtor',
      quantity: '1,5',
      unit: ' kg ',
      storagePlace: 'Freezer',
      frozenOn: '2026-11-20',
      bestBefore: '2027-05-01',
      lowStockThreshold: '0',
    })
    expect(toPantryBody(values)).toEqual({
      name: 'Ärtor',
      quantity: 1.5,
      unit: 'kg',
      storagePlace: 'Freezer',
      frozenOn: '2026-11-20',
      bestBefore: '2027-05-01',
      lowStockThreshold: 0,
    })
  })
})

describe('toFormValues', () => {
  it('turns an item into form text and back', () => {
    const values = toFormValues(pantryPeas)
    expect(values).toEqual({
      name: 'Ärtor',
      quantity: '1',
      unit: 'kg',
      storagePlace: 'Freezer',
      frozenOn: '2026-11-20',
      bestBefore: '',
      lowStockThreshold: '2',
    })
    expect(toPantryBody(pantryItemSchema.parse(values))).toMatchObject({
      quantity: pantryPeas.quantity,
      lowStockThreshold: 2,
    })
    expect(toFormValues({ ...pantryMilk, storagePlace: 'Attic' }).storagePlace).toBe('')
  })
})
