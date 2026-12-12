import { describe, expect, it } from 'vitest'
import { NO_CATEGORY_OPTION, categoryOption } from './groceryCategory'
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

  it('sends a chosen category by its name, "none" included', () => {
    for (const name of ['Mejeri', 'none']) {
      const values = groceryItemSchema.parse({
        name: 'Mjölk',
        quantity: '',
        category: categoryOption(name),
      })
      expect(toItemBody(values)).toEqual({ name: 'Mjölk', quantity: null, category: name })
    }
  })

  it('sends no choice or "Ingen kategori" as a null category', () => {
    for (const category of ['', NO_CATEGORY_OPTION, undefined]) {
      const values = groceryItemSchema.parse({ name: 'Mjölk', quantity: '', category })
      expect(toItemBody(values).category).toBeNull()
    }
  })
})
