import type { CSSProperties, ReactNode } from 'react'
import type { MemberResponse, ScheduleOccurrenceResponse } from '@/shared/api/types'
import { isSameDay } from '@/shared/domain/localDateTime'
import { cn } from '@/shared/lib/cn'
import {
  buildDayTimeline,
  formatHour,
  heightPercent,
  offsetPercent,
  type TimelineBlock,
} from '../domain/dayTimeline'
import { colorOf, type MemberColors } from '../domain/memberColors'
import { formatOccurrenceTime } from '../domain/occurrences'
import { useNow } from '../useNow'

/** Height of one hour on the axis, in px. */
const HOUR_HEIGHT = 48
/** Blocks never get shorter than this, so they stay tappable. */
const MIN_BLOCK_HEIGHT = 24

interface Props {
  day: Date
  /** The occurrences to show (the member filter already applied). */
  occurrences: readonly ScheduleOccurrenceResponse[]
  /** Every member, in `useMembers` order. */
  members: readonly MemberResponse[]
  /** Selected member ids; empty means "Alla": every member has a column. */
  selectedMembers: readonly string[]
  colors: MemberColors
  onSelect: (scheduleEventId: string) => void
}

const householdBlock = 'bg-primary text-primary-foreground'

/** One day on an hour axis: a column per visible member, household events across all of them. */
export function DayTimeline({
  day,
  occurrences,
  members,
  selectedMembers,
  colors,
  onSelect,
}: Props) {
  const now = useNow()
  const columns =
    selectedMembers.length === 0 ? members : members.filter((m) => selectedMembers.includes(m.id))
  const layout = buildDayTimeline(occurrences, day, {
    columnIds: columns.map((m) => m.id),
    knownIds: members.map((m) => m.id),
  })
  const { axisStart, axisEnd } = layout
  const count = Math.max(columns.length, 1)
  const gridColumns: CSSProperties = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const showNow = isSameDay(now, day) && nowMinutes >= axisStart && nowMinutes <= axisEnd

  const allDayMember = (member: MemberResponse) => layout.allDayByMember.get(member.id) ?? []
  const hasAllDay =
    layout.allDayHousehold.length > 0 || columns.some((m) => allDayMember(m).length > 0)

  const blockStyle = (block: TimelineBlock, inColumn: boolean): CSSProperties => ({
    top: `${offsetPercent(block.startMin, axisStart, axisEnd)}%`,
    height: `${heightPercent(block.startMin, block.endMin, axisStart, axisEnd)}%`,
    minHeight: MIN_BLOCK_HEIGHT,
    left: `${(block.lane / block.lanes) * 100}%`,
    width: `${100 / block.lanes}%`,
    // Personal blocks sit in front of household ones; the gap shows where blocks meet.
    zIndex: inColumn ? 10 : 0,
  })

  return (
    <div className="flex flex-col gap-1">
      <div className="flex">
        <div className="w-10 shrink-0" />
        <div className="grid min-w-0 flex-1" style={gridColumns}>
          {columns.map((m) => (
            <div
              key={m.id}
              data-column={m.id}
              className="flex min-w-0 items-center justify-center gap-1.5 px-1 pb-1 text-xs font-bold"
            >
              <span
                aria-hidden
                className={cn('size-2 shrink-0 rounded-full', colorOf(colors, m.id).solid)}
              />
              <span className="truncate">{m.name}</span>
            </div>
          ))}
        </div>
      </div>

      {hasAllDay && (
        <div className="flex pb-1">
          <span className="w-10 shrink-0 pt-1 text-[11px] text-muted-foreground">Heldag</span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {layout.allDayHousehold.map((o) => (
              <AllDayButton
                key={`${o.scheduleEventId}-${o.start}`}
                occurrence={o}
                onSelect={onSelect}
              >
                <span className="truncate">{o.title}</span>
                <span className="truncate text-[11px]">Hela hushållet</span>
              </AllDayButton>
            ))}
            {columns.some((m) => allDayMember(m).length > 0) && (
              <div className="grid gap-1" style={gridColumns}>
                {columns.map((m) => (
                  <div key={m.id} className="flex min-w-0 flex-col gap-1">
                    {allDayMember(m).map((o) => (
                      <AllDayButton
                        key={`${o.scheduleEventId}-${o.start}`}
                        occurrence={o}
                        onSelect={onSelect}
                        color={colorOf(colors, m.id)}
                      >
                        <span className="truncate">{o.title}</span>
                      </AllDayButton>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex pt-2">
        <div
          aria-hidden
          className="relative w-10 shrink-0"
          style={{ height: layout.hours.length * HOUR_HEIGHT }}
        >
          {layout.hours.map((hour, i) => (
            <span
              key={hour}
              className="absolute left-0 -translate-y-[7px] text-[11px] text-muted-foreground"
              style={{ top: i * HOUR_HEIGHT }}
            >
              {formatHour(hour)}
            </span>
          ))}
        </div>
        <div
          className="relative min-w-0 flex-1"
          style={{ height: layout.hours.length * HOUR_HEIGHT }}
        >
          {layout.hours.map((hour, i) => (
            <span
              key={hour}
              aria-hidden
              className="absolute inset-x-0 h-px bg-border"
              style={{ top: i * HOUR_HEIGHT }}
            />
          ))}

          {layout.isEmpty && (
            <p className="pointer-events-none absolute inset-x-0 top-3 text-center text-sm text-muted-foreground">
              Inget inplanerat
            </p>
          )}

          <div className="pointer-events-none absolute inset-0">
            {layout.household.map((block) => (
              <TimelineButton
                key={`${block.occurrence.scheduleEventId}-${block.occurrence.start}`}
                block={block}
                style={blockStyle(block, false)}
                className={cn('rounded-[10px] border-2 border-background', householdBlock)}
                onSelect={onSelect}
                household
              />
            ))}
          </div>

          {columns.map((m, i) => (
            <div
              key={m.id}
              role="group"
              aria-label={m.name}
              className={cn(
                'pointer-events-none absolute inset-y-0 z-10',
                i > 0 && 'border-l border-border',
              )}
              style={{ left: `${(i / count) * 100}%`, width: `${100 / count}%` }}
            >
              {(layout.byMember.get(m.id) ?? []).map((block) => {
                const color = colorOf(colors, m.id)
                return (
                  <TimelineButton
                    key={`${block.occurrence.scheduleEventId}-${block.occurrence.start}`}
                    block={block}
                    style={blockStyle(block, true)}
                    className={cn('rounded-[10px] border-l-4', color.tint, color.ink)}
                    edgeClassName={color.edge}
                    onSelect={onSelect}
                  />
                )
              })}
            </div>
          ))}

          {showNow && (
            <div
              role="img"
              aria-label="Nu"
              className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-destructive"
              style={{ top: `${offsetPercent(nowMinutes, axisStart, axisEnd)}%` }}
            >
              <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-destructive" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

interface TimelineButtonProps {
  block: TimelineBlock
  style: CSSProperties
  className: string
  /** Colour of the left edge (members only). */
  edgeClassName?: string
  household?: boolean
  onSelect: (scheduleEventId: string) => void
}

function TimelineButton({
  block,
  style,
  className,
  edgeClassName,
  household,
  onSelect,
}: TimelineButtonProps) {
  const { occurrence } = block
  return (
    <button
      type="button"
      onClick={() => onSelect(occurrence.scheduleEventId)}
      style={style}
      className={cn(
        'pointer-events-auto absolute flex flex-col overflow-hidden px-1.5 py-1 text-left leading-tight',
        className,
        edgeClassName,
      )}
    >
      <span className="truncate text-xs font-extrabold">{occurrence.title}</span>
      <span className="flex min-w-0 gap-x-1 text-[11px]">
        <span className="truncate">{formatOccurrenceTime(occurrence)}</span>
        {household && (
          <>
            <span aria-hidden>·</span>
            <span className="truncate">Hela hushållet</span>
          </>
        )}
      </span>
    </button>
  )
}

interface AllDayButtonProps {
  occurrence: ScheduleOccurrenceResponse
  onSelect: (scheduleEventId: string) => void
  /** The member's colour; household entries use the navy household style. */
  color?: { tint: string; ink: string; edge: string }
  children: ReactNode
}

function AllDayButton({ occurrence, onSelect, color, children }: AllDayButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(occurrence.scheduleEventId)}
      className={cn(
        'flex min-w-0 flex-col rounded-[10px] px-2 py-1 text-left text-xs font-extrabold leading-tight',
        color ? cn('border-l-4', color.tint, color.ink, color.edge) : householdBlock,
      )}
    >
      {children}
    </button>
  )
}
