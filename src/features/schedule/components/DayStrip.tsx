import {
  isSameDay,
  weekDays,
  weekdayNameOf,
  weekdayShortLabels,
} from '@/shared/domain/localDateTime'
import { cn } from '@/shared/lib/cn'

interface Props {
  /** The selected day; the strip shows the Monday–Sunday week it is in. */
  selected: Date
  today: Date
  onSelect: (day: Date) => void
}

/** The 7 days of the selected week as buttons: weekday, date, and a dot under today. */
export function DayStrip({ selected, today, onSelect }: Props) {
  return (
    <div role="group" aria-label="Dag" className="grid grid-cols-7 gap-1">
      {weekDays(selected).map((day) => {
        const isSelected = isSameDay(day, selected)
        const isToday = isSameDay(day, today)
        return (
          <button
            key={day.getTime()}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(day)}
            className={cn(
              'flex h-14 flex-col items-center justify-center gap-0.5 rounded-[14px] p-0',
              isSelected ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground',
            )}
          >
            <span className="text-[11px] font-semibold">
              {weekdayShortLabels[weekdayNameOf(day)]}
            </span>{' '}
            <span className="text-base font-extrabold">{day.getDate()}</span>
            <span className="flex h-1 items-center">
              {isToday && (
                <span
                  role="img"
                  aria-label="Idag"
                  data-today-dot
                  className="size-1 rounded-full bg-destructive"
                />
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}
