import { z } from 'zod'

const wholeFormatter = new Intl.NumberFormat('sv-SE', {
  style: 'currency',
  currency: 'SEK',
  maximumFractionDigits: 0,
})

const decimalFormatter = new Intl.NumberFormat('sv-SE', {
  style: 'currency',
  currency: 'SEK',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatSek(amount: number): string {
  return Number.isInteger(amount) ? wholeFormatter.format(amount) : decimalFormatter.format(amount)
}

/** Editable text for an amount input: "8000" or "8000,50" (parseAmount accepts both). */
export function formatAmountForInput(amount: number): string {
  return (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).replace('.', ',')
}

export type AmountParseError = 'empty' | 'invalid' | 'negative' | 'tooManyDecimals'

export type AmountParseResult = { ok: true; value: number } | { ok: false; error: AmountParseError }

const AMOUNT_PATTERN = /^\d+(?:[.,]\d+)?$/

export function parseAmount(input: string): AmountParseResult {
  const compact = input.replace(/\s/g, '')
  if (compact === '') return { ok: false, error: 'empty' }
  if (compact.startsWith('-')) return { ok: false, error: 'negative' }
  if (!AMOUNT_PATTERN.test(compact)) return { ok: false, error: 'invalid' }

  const [, decimals = ''] = compact.split(/[.,]/)
  if (decimals.length > 2) return { ok: false, error: 'tooManyDecimals' }

  return { ok: true, value: Number(compact.replace(',', '.')) }
}

const AMOUNT_MESSAGES: Record<AmountParseError, string> = {
  empty: 'Ange ett belopp',
  invalid: 'Ogiltigt belopp',
  negative: 'Beloppet kan inte vara negativt',
  tooManyDecimals: 'Högst två decimaler',
}

export const amountSchema = z.string().transform((input, ctx) => {
  const result = parseAmount(input)
  if (!result.ok) {
    ctx.addIssue({ code: 'custom', message: AMOUNT_MESSAGES[result.error] })
    return z.NEVER
  }
  return result.value
})

export const positiveAmountSchema = amountSchema.refine((value) => value > 0, {
  message: 'Beloppet måste vara större än 0',
})
