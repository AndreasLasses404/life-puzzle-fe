import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap } from '@/features/members/memberNames'
import { formatLocalDate, isSameDay, weekDays, weekRange } from '@/shared/domain/localDateTime'
import { cn } from '@/shared/lib/cn'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { useScheduleOccurrences } from './api/useScheduleOccurrences'
import { DayStrip } from './components/DayStrip'
import { DayTimeline } from './components/DayTimeline'
import { EventSheet, type EventSheetTarget } from './components/EventSheet'
import { MemberFilterChips } from './components/MemberFilterChips'
import { MonthGrid } from './components/MonthGrid'
import { OccurrenceList } from './components/OccurrenceList'
import { memberColorMap } from './domain/memberColors'
import { filterByMembers, occurrencesOnDay } from './domain/occurrences'
import {
  DATE_PARAM,
  VIEW_PARAM,
  formatDayHeading,
  formatRangeTitle,
  monthGridDays,
  monthGridRange,
  parseDateParam,
  parseView,
  stepDate,
  type ScheduleView,
} from './domain/scheduleView'

const views: { view: ScheduleView; label: string }[] = [
  { view: 'vecka', label: 'Vecka' },
  { view: 'dag', label: 'Dag' },
  { view: 'manad', label: 'Månad' },
]

/** The household's schedule: a Monday–Sunday agenda or a single day, with member filters. */
export function SchedulePage() {
  const { id: householdId } = useCurrentHousehold()
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const date = parseDateParam(params.get(DATE_PARAM), today)
  const view = parseView(params.get(VIEW_PARAM))
  const [selectedMembers, setSelectedMembers] = useState<string[]>([])
  const [sheet, setSheet] = useState<EventSheetTarget | null>(null)

  const members = useMembers(householdId)
  const memberList = members.data ?? []
  const colors = memberColorMap(memberList)
  const memberNames = memberNameMap(memberList)
  // Ignore selected members that no longer exist.
  const activeMembers = selectedMembers.filter((id) => memberNames.has(id))

  // One query, picked by view: the month grid in the month view, else the week (the day view
  // reads the same week query as the week view).
  const range = view === 'manad' ? monthGridRange(date) : weekRange(date)
  const occurrences = useScheduleOccurrences(householdId, range.from, range.to)
  const visible = filterByMembers(occurrences.data ?? [], activeMembers)

  function go(nextDate: Date, nextView: ScheduleView = view) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set(DATE_PARAM, formatLocalDate(nextDate))
        next.set(VIEW_PARAM, nextView)
        return next
      },
      { replace: true },
    )
  }

  const unit = view === 'vecka' ? 'vecka' : view === 'manad' ? 'månad' : 'dag'
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-extrabold tracking-tight">Schema</h1>
          <p className="text-sm font-medium text-muted-foreground first-letter:uppercase">
            {formatRangeTitle(date, view)}
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => setSheet({ kind: 'create', day: date })}>
          + Ny händelse
        </Button>
      </header>

      <div className="flex items-center gap-2">
        <div role="group" aria-label="Vy" className="flex rounded-full bg-secondary p-0.5">
          {views.map((v) => (
            <button
              key={v.view}
              type="button"
              aria-pressed={view === v.view}
              onClick={() => go(date, v.view)}
              className={cn(
                'h-8 rounded-full px-3.5 text-sm font-semibold',
                view === v.view ? 'bg-card shadow-xs' : 'text-muted-foreground',
              )}
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={`Föregående ${unit}`}
            onClick={() => go(stepDate(date, view, -1))}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => go(today)}>
            Idag
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={`Nästa ${unit}`}
            onClick={() => go(stepDate(date, view, 1))}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>

      <MemberFilterChips
        members={memberList}
        colors={colors}
        selected={activeMembers}
        onChange={setSelectedMembers}
      />

      {view === 'dag' && <DayStrip selected={date} today={today} onSelect={(day) => go(day)} />}

      {occurrences.isPending ? (
        <div className="flex flex-col gap-3" aria-busy="true" aria-label="Laddar schema">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-16 rounded-[14px]" />
          <Skeleton className="h-16 rounded-[14px]" />
        </div>
      ) : occurrences.isError && !occurrences.data ? (
        <ErrorRetry error={occurrences.error} onRetry={() => void occurrences.refetch()} />
      ) : view === 'manad' ? (
        <div className="flex flex-col gap-3">
          <MonthGrid
            days={monthGridDays(date)}
            selected={date}
            today={today}
            occurrences={visible}
            members={memberList}
            colors={colors}
            onSelectDay={(day) => go(day, 'dag')}
          />
          <p className="text-xs text-muted-foreground">
            Prickarna visar vem som har planer · stapeln betyder en plan för alla · tryck på en dag
            för att öppna den
          </p>
        </div>
      ) : view === 'dag' ? (
        <section aria-labelledby={`day-${formatLocalDate(date)}`}>
          <h2 id={`day-${formatLocalDate(date)}`} className="sr-only">
            {formatDayHeading(date)}
          </h2>
          <DayTimeline
            day={date}
            occurrences={visible}
            members={memberList}
            selectedMembers={activeMembers}
            colors={colors}
            onSelect={(eventId) => setSheet({ kind: 'edit', eventId })}
          />
        </section>
      ) : (
        <div className="flex flex-col gap-4">
          {weekDays(date).map((day) => (
            <section
              key={formatLocalDate(day)}
              aria-labelledby={`day-${formatLocalDate(day)}`}
              className="flex flex-col gap-2"
            >
              <h2
                id={`day-${formatLocalDate(day)}`}
                className={cn(
                  'text-sm font-bold first-letter:uppercase',
                  isSameDay(day, today) ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {formatDayHeading(day)}
                {isSameDay(day, today) && ' · idag'}
              </h2>
              <OccurrenceList
                occurrences={occurrencesOnDay(visible, day)}
                colors={colors}
                memberNames={memberNames}
                onSelect={(eventId) => setSheet({ kind: 'edit', eventId })}
              />
            </section>
          ))}
        </div>
      )}

      <EventSheet
        householdId={householdId}
        target={sheet}
        members={memberList}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
