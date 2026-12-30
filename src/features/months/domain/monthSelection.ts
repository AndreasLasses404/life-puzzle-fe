import type { MonthResponse } from '@/shared/api/types'
import { addMonths, compareYearMonth, type YearMonth } from '@/shared/domain/yearMonth'

/** The latest month strictly before `target`, or null. */
export function findSourceMonth(months: MonthResponse[], target: YearMonth): MonthResponse | null {
  return months
    .filter((m) => compareYearMonth(m, target) < 0)
    .reduce<MonthResponse | null>(
      (latest, m) => (latest === null || compareYearMonth(m, latest) > 0 ? m : latest),
      null,
    )
}

/** The latest month in the list, or null when there is none. */
export function latestMonth(months: MonthResponse[]): MonthResponse | null {
  return months.reduce<MonthResponse | null>(
    (acc, m) => (acc === null || compareYearMonth(m, acc) > 0 ? m : acc),
    null,
  )
}

/** True when there is at least one month and `target` is exactly the latest month + 1. */
export function isNextMonth(months: MonthResponse[], target: YearMonth): boolean {
  const latest = latestMonth(months)
  return latest !== null && compareYearMonth(addMonths(latest, 1), target) === 0
}
