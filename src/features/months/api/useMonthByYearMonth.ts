import type { MonthDetailResponse } from '@/shared/api/types'
import type { YearMonth } from '@/shared/domain/yearMonth'
import { useMonthDetail } from './useMonthDetail'
import { useMonths } from './useMonths'

export type MonthLookup =
  | { status: 'loading'; refetch: () => void }
  | { status: 'missing'; refetch: () => void }
  | { status: 'error'; error: unknown; refetch: () => void }
  | { status: 'found'; month: MonthDetailResponse; refetch: () => void }

export function useMonthByYearMonth(householdId: string, ym: YearMonth): MonthLookup {
  const months = useMonths(householdId)
  const monthId = months.data?.find((m) => m.year === ym.year && m.month === ym.month)?.id
  const detail = useMonthDetail(householdId, monthId)

  if (months.error && !months.data)
    return { status: 'error', error: months.error, refetch: () => void months.refetch() }
  if (!months.data) return { status: 'loading', refetch: () => void months.refetch() }
  if (monthId === undefined) return { status: 'missing', refetch: () => void months.refetch() }
  if (detail.data)
    return { status: 'found', month: detail.data, refetch: () => void detail.refetch() }
  if (detail.error)
    return { status: 'error', error: detail.error, refetch: () => void detail.refetch() }
  return { status: 'loading', refetch: () => void detail.refetch() }
}
