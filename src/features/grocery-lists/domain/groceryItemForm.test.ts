import { describe, expect, it } from 'vitest'
import { groceryItemSchema, toItemBody } from './groceryItemForm'

const firstMessage = (values: unknown) => {
  const result = groceryItemSchema.safeParse(values)
  return result.success ? null : result.error.issues[0]?.message
}

describe('groceryItemSchema', () => {
  it('requires a non-blank name', () => {
    expect(firstMessage({ name: '  ', quantity: '' })).toBe('Ange en vara')
  })

  it('limits name to 200 and quantity to 50 characters', () => {
    expect(firstMessage({ name: 'x'.repeat(201), quantity: '' })).toBe('Högst 200 tecken')
    expect(firstMessage({ name: 'Mjölk', quantity: 'x'.repeat(51) })).toBe('Högst 50 tecken')
  })

  it('trims and sends a blank quantity as null', () => {
    const values = groceryItemSchema.parse({ name: ' Mjölk ', quantity: ' ' })
    expect(toItemBody(values)).toEqual({ name: 'Mjölk', quantity: null, category: null })
    expect(toItemBody(groceryItemSchema.parse({ name: 'Ägg', quantity: ' 12 ' }))).toEqual({
      name: 'Ägg',
      quantity: '12',
      category: null,
    })
  })

  it('sends a chosen category by its name', () => {
    const values = groceryItemSchema.parse({ name: 'Mjölk', quantity: '', category: 'Dairy' })
    expect(toItemBody(values)).toEqual({ name: 'Mjölk', quantity: null, category: 'Dairy' })
  })

  it('sends empty or "none" as a null category', () => {
    for (const category of ['', 'none']) {
      const values = groceryItemSchema.parse({ name: 'Mjölk', quantity: '', category })
      expect(toItemBody(values).category).toBeNull()
    }
  })

  it('rejects an unknown category', () => {
    expect(firstMessage({ name: 'Mjölk', quantity: '', category: 'Pets' })).not.toBeNull()
    expect(firstMessage({ name: 'Mjölk', quantity: '', category: 'dairy' })).not.toBeNull()
  })
})
