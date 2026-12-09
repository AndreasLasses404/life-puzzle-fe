import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { ApiError } from '@/shared/api/apiError'
import type { MemberResponse } from '@/shared/api/types'
import { weekdayNames, weekdayShortLabels } from '@/shared/domain/localDateTime'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { FormError } from '@/shared/ui/FormError'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { Skeleton } from '@/shared/ui/skeleton'
import { scheduleKeys } from '../api/scheduleKeys'
import { useScheduleEvent } from '../api/useScheduleEvent'
import {
  useCreateScheduleEvent,
  useDeleteScheduleEvent,
  useUpdateScheduleEvent,
} from '../api/useScheduleEventMutations'
import {
  emptyEventForm,
  fromEvent,
  mapFieldErrors,
  scheduleEventSchema,
  toEventBody,
  type ScheduleEventFormValues,
} from '../domain/scheduleEventForm'

/** What the sheet is open for: a new event starting on `day`, or an existing event (its whole series). */
export type EventSheetTarget = { kind: 'create'; day: Date } | { kind: 'edit'; eventId: string }

interface Props {
  householdId: string
  /** Null keeps the sheet closed. */
  target: EventSheetTarget | null
  members: readonly MemberResponse[]
  onClose: () => void
}

const HOUSEHOLD = 'household'

const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

/** Create an event, or edit/delete an existing one. The schedule refetches after every change. */
export function EventSheet({ householdId, target, members, onClose }: Props) {
  return (
    <ResponsiveSheet
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={target?.kind === 'edit' ? 'Ändra händelse' : 'Ny händelse'}
    >
      {target?.kind === 'create' && (
        <EventForm
          key={`new-${target.day.getTime()}`}
          householdId={householdId}
          members={members}
          initial={emptyEventForm(target.day)}
          onClose={onClose}
        />
      )}
      {target?.kind === 'edit' && (
        <EditLoader
          key={target.eventId}
          householdId={householdId}
          eventId={target.eventId}
          members={members}
          onClose={onClose}
        />
      )}
    </ResponsiveSheet>
  )
}

/** The event was removed by someone else: close, refetch the schedule and say so. */
function useEventGone(householdId: string, onClose: () => void) {
  const queryClient = useQueryClient()
  return () => {
    onClose()
    void queryClient.invalidateQueries({ queryKey: scheduleKeys.all(householdId) })
    toast.error('Händelsen finns inte längre')
  }
}

function EditLoader({
  householdId,
  eventId,
  members,
  onClose,
}: {
  householdId: string
  eventId: string
  members: readonly MemberResponse[]
  onClose: () => void
}) {
  const event = useScheduleEvent(householdId, eventId)
  const gone = useEventGone(householdId, onClose)
  const notFound = isNotFound(event.error)

  useEffect(() => {
    if (notFound) gone()
    // `gone` is recreated every render; the 404 itself is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notFound])

  if (event.data) {
    return (
      <EventForm
        householdId={householdId}
        members={members}
        initial={fromEvent(event.data)}
        eventId={eventId}
        isRecurring={event.data.repeatDays.length > 0}
        onClose={onClose}
      />
    )
  }
  if (event.error && !notFound)
    return <ErrorRetry error={event.error} onRetry={() => void event.refetch()} />
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-9" />
      <Skeleton className="h-9" />
      <Skeleton className="h-9" />
    </div>
  )
}

interface FormProps {
  householdId: string
  members: readonly MemberResponse[]
  initial: ScheduleEventFormValues
  /** Present when editing. */
  eventId?: string
  isRecurring?: boolean
  onClose: () => void
}

function EventForm({
  householdId,
  members,
  initial,
  eventId,
  isRecurring = false,
  onClose,
}: FormProps) {
  const create = useCreateScheduleEvent(householdId)
  const update = useUpdateScheduleEvent(householdId)
  const remove = useDeleteScheduleEvent(householdId)
  const gone = useEventGone(householdId, onClose)
  const [formError, setFormError] = useState<unknown>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleEventFormValues>({
    resolver: zodResolver(scheduleEventSchema),
    defaultValues: initial,
  })
  const isAllDay = useWatch({ control, name: 'isAllDay' })
  const repeatDays = useWatch({ control, name: 'repeatDays' })

  function handleError(error: unknown) {
    if (isNotFound(error)) {
      gone()
      return
    }
    if (error instanceof ApiError && error.status === 400) {
      const { fields, hasUnmatched } = mapFieldErrors(error.fieldErrors)
      const matched = Object.entries(fields)
      for (const [field, message] of matched) {
        setError(field as keyof ScheduleEventFormValues, { type: 'server', message })
      }
      if (matched.length > 0 && !hasUnmatched) return
    }
    setFormError(error)
  }

  async function onSubmit(values: ScheduleEventFormValues) {
    setFormError(null)
    const body = toEventBody(values)
    try {
      if (eventId) await update.mutateAsync({ eventId, body })
      else await create.mutateAsync(body)
      onClose()
    } catch (e) {
      handleError(e)
    }
  }

  async function onDelete() {
    if (!eventId) return
    setFormError(null)
    try {
      await remove.mutateAsync(eventId)
      onClose()
    } catch (e) {
      handleError(e)
    }
  }

  const startReg = register('startDate')
  const fieldError = (message: string | undefined) =>
    message ? (
      <p role="alert" className="text-destructive text-sm">
        {message}
      </p>
    ) : null
  const startError = errors.startDate?.message ?? errors.startTime?.message
  const endError = errors.endDate?.message ?? errors.endTime?.message

  return (
    <>
      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        noValidate
        className="flex flex-col gap-4"
      >
        {isRecurring && (
          <p role="note" className="rounded-lg bg-warn p-3 text-sm text-warn-foreground">
            Händelsen upprepas. Ändringar och borttagning gäller alla upprepningar.
          </p>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="event-title">Titel</Label>
          <Input
            id="event-title"
            autoComplete="off"
            aria-invalid={errors.title ? true : undefined}
            {...register('title')}
          />
          {fieldError(errors.title?.message)}
        </div>
        <Controller
          control={control}
          name="memberId"
          render={({ field }) => (
            <div className="flex flex-col gap-2">
              <Label htmlFor="event-member">Vem</Label>
              <Select
                value={field.value === '' ? HOUSEHOLD : field.value}
                onValueChange={(value) => field.onChange(value === HOUSEHOLD ? '' : value)}
              >
                <SelectTrigger
                  id="event-member"
                  className="w-full"
                  aria-invalid={errors.memberId ? true : undefined}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={HOUSEHOLD}>Hela hushållet</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldError(errors.memberId?.message)}
            </div>
          )}
        />
        <Controller
          control={control}
          name="isAllDay"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <Checkbox
                id="event-all-day"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
              <Label htmlFor="event-all-day">Heldag</Label>
            </div>
          )}
        />
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="event-start-date">Startdatum</Label>
              <Input
                id="event-start-date"
                type="date"
                aria-invalid={startError ? true : undefined}
                {...startReg}
                onChange={(e) => {
                  // Keep the end on the start's day when the start moves past it (or the two were the same day).
                  const [previous, end, next] = [
                    getValues('startDate'),
                    getValues('endDate'),
                    e.target.value,
                  ]
                  if (next !== '' && (end === previous || end < next)) setValue('endDate', next)
                  void startReg.onChange(e)
                }}
              />
            </div>
            {!isAllDay && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="event-start-time">Starttid</Label>
                <Input
                  id="event-start-time"
                  type="time"
                  aria-invalid={startError ? true : undefined}
                  {...register('startTime')}
                />
              </div>
            )}
          </div>
          {fieldError(startError)}
        </div>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="event-end-date">{isAllDay ? 'Till och med' : 'Slutdatum'}</Label>
              <Input
                id="event-end-date"
                type="date"
                aria-invalid={endError ? true : undefined}
                {...register('endDate')}
              />
            </div>
            {!isAllDay && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="event-end-time">Sluttid</Label>
                <Input
                  id="event-end-time"
                  type="time"
                  aria-invalid={endError ? true : undefined}
                  {...register('endTime')}
                />
              </div>
            )}
          </div>
          {fieldError(endError)}
        </div>
        <div className="flex flex-col gap-2">
          <span id="event-repeat-label" className="text-sm font-medium">
            Upprepa varje vecka
          </span>
          <div role="group" aria-labelledby="event-repeat-label" className="grid grid-cols-7 gap-1">
            {weekdayNames.map((day) => {
              const selected = repeatDays.includes(day)
              return (
                <Button
                  key={day}
                  type="button"
                  size="sm"
                  variant={selected ? 'default' : 'outline'}
                  aria-pressed={selected}
                  className="px-0"
                  onClick={() => {
                    const next = selected
                      ? repeatDays.filter((d) => d !== day)
                      : [...repeatDays, day]
                    setValue('repeatDays', next, { shouldDirty: true })
                    if (next.length === 0) setValue('repeatUntil', '')
                  }}
                >
                  {weekdayShortLabels[day]}
                </Button>
              )
            })}
          </div>
          {fieldError(errors.repeatDays?.message)}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="event-repeat-until">Upprepa till</Label>
          <Input
            id="event-repeat-until"
            type="date"
            disabled={repeatDays.length === 0}
            aria-invalid={errors.repeatUntil ? true : undefined}
            {...register('repeatUntil')}
          />
          {fieldError(errors.repeatUntil?.message)}
        </div>
        <FormError error={formError} />
        <Button type="submit" disabled={isSubmitting}>
          Spara
        </Button>
        {eventId && (
          <Button
            type="button"
            variant="destructive"
            disabled={isSubmitting}
            onClick={() => setConfirmingDelete(true)}
          >
            Ta bort händelse
          </Button>
        )}
      </form>
      {eventId && (
        <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Ta bort händelsen?</AlertDialogTitle>
              <AlertDialogDescription>
                {isRecurring
                  ? 'Händelsen upprepas. Hela serien tas bort, med alla upprepningar.'
                  : 'Händelsen tas bort.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Avbryt</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => void onDelete()}>
                Ta bort
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  )
}
