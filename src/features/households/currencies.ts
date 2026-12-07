export const CURRENCIES = [
  { code: 'SEK', label: 'SEK – svensk krona' },
  { code: 'NOK', label: 'NOK – norsk krone' },
  { code: 'DKK', label: 'DKK – dansk krone' },
  { code: 'EUR', label: 'EUR – euro' },
] as const

export const DEFAULT_CURRENCY = 'SEK'

/** The supported currencies, plus `current` (labelled with just its code) if it is not one of them. */
export function currencyOptions(current?: string): { code: string; label: string }[] {
  const options: { code: string; label: string }[] = [...CURRENCIES]
  if (current && !options.some((c) => c.code === current)) {
    options.push({ code: current, label: current })
  }
  return options
}
