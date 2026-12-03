import type { MonthEntryResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { UNKNOWN_MEMBER } from '@/features/settlement/memberNames'

interface Props {
  entries: MonthEntryResponse[]
  memberNames: Map<string, string>
  emptyText: string
  onSelect?: (entry: MonthEntryResponse) => void
}

export function EntryList({ entries, memberNames, emptyText, onSelect }: Props) {
  if (entries.length === 0) return <p className="py-4 text-muted-foreground">{emptyText}</p>
  const sorted = [...entries].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc))
  return (
    <ul className="divide-y">
      {sorted.map((entry) => {
        const row = (
          <>
            <span className="flex-1 text-left">{entry.description}</span>
            <span className="text-sm text-muted-foreground">
              {memberNames.get(entry.memberId) ?? UNKNOWN_MEMBER}
            </span>
            <span className="tabular-nums">{formatSek(entry.amount)}</span>
          </>
        )
        return (
          <li key={entry.id}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(entry)}
                className="flex w-full items-center gap-3 py-3 hover:bg-accent"
              >
                {row}
              </button>
            ) : (
              <div className="flex items-center gap-3 py-3">{row}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
