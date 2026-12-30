import { Copy } from 'lucide-react'
import type { MonthDetailResponse } from '@/shared/api/types'
import { monthName } from '@/shared/domain/yearMonth'
import { useMonths } from '../api/useMonths'
import { isSettled } from '../domain/monthStatus'

interface Props {
  householdId: string
  month: MonthDetailResponse
}

/** Tells which month an unsettled month was copied from, so the user knows to update what changed. */
export function CopiedFromNote({ householdId, month }: Props) {
  const months = useMonths(householdId)
  const sourceId = month.copiedFromMonthId
  if (!sourceId || isSettled(month.status)) return null
  // While the list is still loading, wait instead of flashing the fallback text.
  if (!months.data && !months.error) return null
  const source = months.data?.find((m) => m.id === sourceId)
  const from = source ? monthName(source.month) : 'en tidigare månad'
  return (
    <div className="flex items-center gap-2.5 rounded-[14px] bg-[#FBEBC8] px-3.5 py-3 text-[13px] text-[#5C4210]">
      <Copy aria-hidden className="size-4 shrink-0" />
      <p>{`Kopierad från ${from}. Uppdatera det som har ändrats.`}</p>
    </div>
  )
}
