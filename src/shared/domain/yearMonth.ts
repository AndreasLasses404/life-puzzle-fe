export type YearMonth = { year: number; month: number }

const ROUTE_PARAM_PATTERN = /^(\d{4})-(\d{2})$/

export function currentYearMonth(now: Date = new Date()): YearMonth {
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

export function addMonths(ym: YearMonth, delta: number): YearMonth {
  const index = ym.year * 12 + (ym.month - 1) + delta
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 }
}

export function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return a.year - b.year || a.month - b.month
}

export function toRouteParam(ym: YearMonth): string {
  return `${ym.year}-${String(ym.month).padStart(2, '0')}`
}

export function fromRouteParam(s: string): YearMonth | null {
  const match = ROUTE_PARAM_PATTERN.exec(s)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  return { year, month }
}

const monthFormatter = new Intl.DateTimeFormat('sv-SE', { month: 'long', timeZone: 'UTC' })

export function monthName(month: number): string {
  return monthFormatter.format(new Date(Date.UTC(2000, month - 1, 1)))
}

export function formatYearMonth(ym: YearMonth): string {
  return `${monthName(ym.month)} ${ym.year}`
}

export function formatYearMonthTitle(ym: YearMonth): string {
  const text = formatYearMonth(ym)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
