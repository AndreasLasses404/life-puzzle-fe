import { describe, expect, it } from 'vitest'
import {
  amountSchema,
  formatAmountForInput,
  formatMoney,
  parseAmount,
  positiveAmountSchema,
} from './money'

const normalize = (s: string) => s.replace(/[\u00A0\u202F]/g, ' ')

describe('formatMoney', () => {
  it('formats whole SEK amounts without decimals', () => {
    expect(normalize(formatMoney(8000, 'SEK'))).toBe('8 000 kr')
  })

  it('formats fractional SEK amounts with two decimals', () => {
    expect(normalize(formatMoney(1240.5, 'SEK'))).toBe('1 240,50 kr')
  })

  it('formats in the given currency', () => {
    expect(normalize(formatMoney(8000, 'EUR'))).toBe('8 000 €')
  })

  it('formats repeatedly with the same currency consistently (cached formatters)', () => {
    expect(formatMoney(1240.5, 'EUR')).toBe(formatMoney(1240.5, 'EUR'))
    expect(formatMoney(8000, 'EUR')).not.toBe(formatMoney(8000, 'SEK'))
  })
})

describe('parseAmount', () => {
  it.each([
    ['1 240,50', 1240.5],
    ['1240.5', 1240.5],
    ['1 240', 1240],
    ['1\u00A0240', 1240],
    ['1\u202F240,50', 1240.5],
    ['1\u00A0240,50', 1240.5],
    [' 450 ', 450],
    ['0', 0],
  ])('parses %j as %d', (input, expected) => {
    expect(parseAmount(input)).toEqual({ ok: true, value: expected })
  })

  it.each([
    ['12,345', 'tooManyDecimals'],
    ['-5', 'negative'],
    ['abc', 'invalid'],
    ['', 'empty'],
    ['1,2,3', 'invalid'],
  ])('rejects %j with %s', (input, error) => {
    expect(parseAmount(input)).toEqual({ ok: false, error })
  })
})

describe('amountSchema', () => {
  it('parses a valid amount string into a number', () => {
    expect(amountSchema.parse('1 240,50')).toBe(1240.5)
  })

  it('returns the Swedish message for an empty input', () => {
    const result = amountSchema.safeParse('')
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Ange ett belopp')
  })

  it('returns the Swedish message for an invalid input', () => {
    const result = amountSchema.safeParse('abc')
    expect(result.error?.issues[0]?.message).toBe('Ogiltigt belopp')
  })

  it('returns the Swedish message for a negative input', () => {
    const result = amountSchema.safeParse('-5')
    expect(result.error?.issues[0]?.message).toBe('Beloppet kan inte vara negativt')
  })

  it('returns the Swedish message for too many decimals', () => {
    const result = amountSchema.safeParse('12,345')
    expect(result.error?.issues[0]?.message).toBe('Högst två decimaler')
  })
})

describe('positiveAmountSchema', () => {
  it('accepts a positive amount', () => {
    expect(positiveAmountSchema.parse('450')).toBe(450)
  })

  it('rejects a non-numeric input with the invalid-amount message', () => {
    const result = positiveAmountSchema.safeParse('abc')
    expect(result.error?.issues[0]?.message).toBe('Ogiltigt belopp')
  })

  it('rejects zero with the Swedish message', () => {
    const result = positiveAmountSchema.safeParse('0')
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Beloppet måste vara större än 0')
  })
})

describe('formatAmountForInput', () => {
  it.each([
    [8000, '8000'],
    [8000.5, '8000,50'],
    [1240.25, '1240,25'],
    [0, '0'],
  ])('formats %d as %j', (value, expected) => {
    expect(formatAmountForInput(value)).toBe(expected)
  })

  it('round-trips through parseAmount', () => {
    expect(parseAmount(formatAmountForInput(1240.5))).toEqual({ ok: true, value: 1240.5 })
  })
})
