import type { MemberResponse, ScheduleOccurrenceResponse } from '@/shared/api/types'
import {
  formatLocalDate,
  isSameDay,
  weekdayNames,
  weekdayShortLabels,
} from '@/shared/domain/localDateTime'
import { cn } from '@/shared/lib/cn'
import { colorOf, householdColor, type MemberColors } from '../domain/memberColors'
import { occurrencesOnDay } from '../domain/occurrences'
import { formatDayHeading } from '../domain/scheduleView'

interface MonthGridProps {
  /** Every day of the grid, Monday first; a whole number of weeks. */
  days: readonly Date[]
  /** The date in the URL: its month is "the displayed month" and its cell is tinted. */
  selected: Date
  today: Date
  /** Occurrences to show (the member filter already applied). */
  occurrences: readonly ScheduleOccurrenceResponse[]
  /** In display order: a day's dots follow it. */
  members: readonly Pick<MemberResponse, 'id'>[]
  colors: MemberColors
  onSelectDay: (day: Date) => void
}

function planCount(count: number): string {
  if (count === 0) return 'inga planer'
  return count === 1 ? '1 plan' : `${count} planer`
}

/** A Monday-first month grid: a dot per member with plans, a bar for household-wide plans. */
export function MonthGrid({
  days,
  selected,
  today,
  occurrences,
  members,
  colors,
  onSelectDay,
}: MonthGridProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-7 text-center">
        {weekdayNames.map((name) => (
          <span key={name} className="text-xs font-bold text-muted-foreground">
            {weekdayShortLabels[name]}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const onDay = occurrencesOnDay(occurrences, day)
          const withPlans = new Set(onDay.map((o) => o.memberId))
          const dotMembers = members.filter((m) => withPlans.has(m.id))
          const householdWide = onDay.some((o) => !o.memberId)
          const isToday = isSameDay(day, today)
          const outside = day.getMonth() !== selected.getMonth()
          return (
            <button
              key={formatLocalDate(day)}
              type="button"
              aria-label={`${formatDayHeading(day)}, ${planCount(onDay.length)}`}
              data-date={formatLocalDate(day)}
              onClick={() => onSelectDay(day)}
              className={cn(
                'flex h-16 flex-col items-center gap-1 rounded-[10px] px-0.5 py-1 text-sm font-semibold',
                isSameDay(day, selected) && 'bg-accent',
                outside && !isToday && 'text-muted-foreground',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'flex size-6 items-center justify-center rounded-full',
                  isToday && 'bg-primary text-primary-foreground',
                )}
              >
                {day.getDate()}
              </span>
              <span aria-hidden className="flex h-1.5 flex-wrap justify-center gap-0.5">
                {dotMembers.map((m) => (
                  <span
                    key={m.id}
                    data-dot={m.id}
                    className={cn('size-1.5 rounded-full', colorOf(colors, m.id).solid)}
                  />
                ))}
              </span>
              <span
                aria-hidden
                data-bar={householdWide ? '' : undefined}
                className={cn(
                  'h-1 w-4/5 rounded-full',
                  householdWide ? householdColor.solid : 'invisible',
                )}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
