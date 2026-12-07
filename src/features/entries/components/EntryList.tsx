import type { MonthEntryResponse } from '@/shared/api/types'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { nameOf } from '@/features/members/memberNames'

interface Props {
  entries: MonthEntryResponse[]
  memberNames: Map<string, string>
  emptyText: string
  onSelect?: (entry: MonthEntryResponse) => void
  /** Rows failing the predicate render as plain, non-interactive rows. Defaults to all selectable. */
  canSelect?: (entry: MonthEntryResponse) => boolean
}

export function EntryList({ entries, memberNames, emptyText, onSelect, canSelect }: Props) {
  const formatMoney = useFormatMoney()
  if (entries.length === 0)
    return (
      <p className="rounded-[20px] bg-card px-[18px] py-4 text-muted-foreground">{emptyText}</p>
    )
  const sorted = [...entries].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc))
  return (
    <ul className="divide-y divide-secondary rounded-[20px] bg-card px-[18px]">
      {sorted.map((entry) => {
        const row = (
          <>
            <span className="flex-1 text-left">{entry.description}</span>
            <span className="text-xs text-muted-foreground">
              {nameOf(memberNames, entry.memberId)}
            </span>
            <span className="font-semibold tabular-nums">{formatMoney(entry.amount)}</span>
          </>
        )
        return (
          <li key={entry.id}>
            {onSelect && (canSelect?.(entry) ?? true) ? (
              <button
                type="button"
                onClick={() => onSelect(entry)}
                className="flex min-h-[46px] w-full items-center gap-3 py-2 text-sm"
              >
                {row}
              </button>
            ) : (
              <div className="flex min-h-[46px] items-center gap-3 py-2 text-sm">{row}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
