import { Repeat } from 'lucide-react'
import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import { cn } from '@/shared/lib/cn'
import { colorOf, type MemberColors } from '../domain/memberColors'
import { formatOccurrenceTime } from '../domain/occurrences'

interface Props {
  occurrences: readonly ScheduleOccurrenceResponse[]
  colors: MemberColors
  memberNames: ReadonlyMap<string, string>
  onSelect: (scheduleEventId: string) => void
}

/** Occurrences of one day, as given (already ordered). Each opens its event when tapped. */
export function OccurrenceList({ occurrences, colors, memberNames, onSelect }: Props) {
  if (occurrences.length === 0)
    return (
      <p className="rounded-[14px] bg-card/60 px-3.5 py-3 text-sm text-muted-foreground">
        Inget inplanerat
      </p>
    )
  return (
    <ul className="flex flex-col gap-2">
      {occurrences.map((o) => (
        <li key={`${o.scheduleEventId}-${o.start}`}>
          <button
            type="button"
            onClick={() => onSelect(o.scheduleEventId)}
            className={cn(
              'flex w-full flex-col gap-0.5 rounded-[14px] border-l-4 bg-card px-3.5 py-2.5 text-left',
              colorOf(colors, o.memberId).edge,
            )}
          >
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-base font-bold">{o.title}</span>
              {o.isRecurring && (
                <span className="flex shrink-0 items-center text-muted-foreground" title="Upprepas">
                  <Repeat aria-hidden className="size-3.5" />
                  <span className="sr-only">Upprepas</span>
                </span>
              )}
            </span>
            <span className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
              <span>{formatOccurrenceTime(o)}</span>
              <span aria-hidden>·</span>
              <span>
                {o.memberId ? (memberNames.get(o.memberId) ?? 'Okänd') : 'Hela hushållet'}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
