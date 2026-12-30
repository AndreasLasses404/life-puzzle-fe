import { compareYearMonth } from '@/shared/domain/yearMonth'

/** A copy of `months` sorted newest first by year and month, whatever order the API returned. */
export function sortMonthsNewestFirst<T extends { year: number; month: number }>(months: T[]): T[] {
  return [...months].sort((a, b) => compareYearMonth(b, a))
}
