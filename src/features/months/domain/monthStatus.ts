import type { YearMonth } from '@/shared/domain/yearMonth'

export const MonthStatus = {
  New: 'New',
  Open: 'Open',
  Settled: 'Settled',
} as const

export type MonthStatus = (typeof MonthStatus)[keyof typeof MonthStatus]

/** The API types `status` as a plain string; anything unknown reads as Open. */
export function toMonthStatus(status: string): MonthStatus {
  return status === MonthStatus.New || status === MonthStatus.Settled ? status : MonthStatus.Open
}

export function isSettled(status: string): boolean {
  return toMonthStatus(status) === MonthStatus.Settled
}

/** "5 december", with the year appended only when it differs from `ym`'s year. Local time zone. */
export function formatSettledDate(settledAtUtc: string, ym: YearMonth): string {
  const date = new Date(settledAtUtc)
  const sameYear = date.getFullYear() === ym.year
  return new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

/** "Ny", "Öppen" or "Avräknad 5 december". */
export function formatMonthStatus(
  status: string,
  settledAtUtc: string | null | undefined,
  ym: YearMonth,
): string {
  switch (toMonthStatus(status)) {
    case MonthStatus.New:
      return 'Ny'
    case MonthStatus.Settled:
      return settledAtUtc ? `Avräknad ${formatSettledDate(settledAtUtc, ym)}` : 'Avräknad'
    default:
      return 'Öppen'
  }
}
