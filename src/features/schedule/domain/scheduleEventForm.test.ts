import { describe, expect, it } from 'vitest'
import { ids, scheduleEvents } from '@/test/msw/fixtures'
import {
  emptyEventForm,
  fromEvent,
  mapFieldErrors,
  scheduleEventSchema,
  toEventBody,
  type ScheduleEventFormValues,
} from './scheduleEventForm'

// 2026-12-09 is a Wednesday.
const base: ScheduleEventFormValues = {
  title: 'Tandläkare',
  memberId: '',
  isAllDay: false,
  startDate: '2026-12-09',
  startTime: '09:00',
  endDate: '2026-12-09',
  endTime: '10:00',
  repeatDays: [],
  repeatUntil: '',
}

/** The messages of the issues the schema reports, keyed by the field they land on. */
function issues(values: Partial<ScheduleEventFormValues>) {
  const result = scheduleEventSchema.safeParse({ ...base, ...values })
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]))
}

describe('scheduleEventSchema', () => {
  it('accepts a plain timed event', () => {
    expect(scheduleEventSchema.safeParse(base).success).toBe(true)
  })

  describe('title', () => {
    it('is trimmed', () => {
      const result = scheduleEventSchema.parse({ ...base, title: '  Tandläkare  ' })
      expect(result.title).toBe('Tandläkare')
    })
    it('is required', () => {
      expect(issues({ title: '' }).title).toBe('Ange en titel')
      expect(issues({ title: '   ' }).title).toBe('Ange en titel')
    })
    it('is at most 200 characters', () => {
      expect(issues({ title: 'x'.repeat(200) })).toEqual({})
      expect(issues({ title: 'x'.repeat(201) }).title).toBe('Högst 200 tecken')
    })
  })

  describe('end after start', () => {
    it('rejects an end equal to or before the start', () => {
      expect(issues({ endTime: '09:00' }).endDate).toBe('Sluttiden måste vara efter starttiden')
      expect(issues({ endTime: '08:00' }).endDate).toBe('Sluttiden måste vara efter starttiden')
      expect(issues({ endDate: '2026-12-08' }).endDate).toBe(
        'Sluttiden måste vara efter starttiden',
      )
    })
    it('accepts an end on a later day', () => {
      expect(issues({ endDate: '2026-12-10', endTime: '08:00' })).toEqual({})
    })
    it('for all-day events only compares the dates, with an inclusive end', () => {
      const allDay = { isAllDay: true, startTime: '', endTime: '' }
      expect(issues({ ...allDay, endDate: '2026-12-09' })).toEqual({})
      expect(issues({ ...allDay, endDate: '2026-12-11' })).toEqual({})
      expect(issues({ ...allDay, endDate: '2026-12-08' }).endDate).toBe(
        'Slutdatumet får inte vara före startdatumet',
      )
    })
  })

  describe('dates and times', () => {
    it('asks for missing or malformed values', () => {
      expect(issues({ startDate: '' }).startDate).toBe('Ange ett startdatum')
      expect(issues({ endDate: '' }).endDate).toBe('Ange ett slutdatum')
      expect(issues({ startTime: '' }).startTime).toBe('Ange en starttid')
      expect(issues({ endTime: '25:00' }).endTime).toBe('Ange en sluttid')
    })
    it('ignores the times of an all-day event', () => {
      expect(issues({ isAllDay: true, startTime: '', endTime: '' })).toEqual({})
    })
  })

  describe('repeat days', () => {
    it('must include the weekday of the start', () => {
      expect(issues({ repeatDays: ['Monday', 'Friday'] }).repeatDays).toBe(
        'Upprepningen måste inkludera startdagen (onsdag)',
      )
      expect(issues({ repeatDays: ['Wednesday', 'Friday'] })).toEqual({})
    })
    it('are not checked when there are none', () => {
      expect(issues({ repeatDays: [] })).toEqual({})
    })
    it('limit a repeating occurrence to 24 hours', () => {
      const repeat: Partial<ScheduleEventFormValues> = { repeatDays: ['Wednesday'] }
      expect(issues({ ...repeat, endDate: '2026-12-10', endTime: '09:00' })).toEqual({})
      expect(issues({ ...repeat, endDate: '2026-12-10', endTime: '09:01' }).endDate).toBe(
        'En händelse som upprepas kan vara högst 24 timmar lång',
      )
    })
    it('let a repeating all-day event cover one day but not two', () => {
      const allDay: Partial<ScheduleEventFormValues> = { isAllDay: true, repeatDays: ['Wednesday'] }
      expect(issues({ ...allDay, endDate: '2026-12-09' })).toEqual({})
      expect(issues({ ...allDay, endDate: '2026-12-10' }).endDate).toBe(
        'En händelse som upprepas kan vara högst 24 timmar lång',
      )
    })
    it('count a daylight-saving day as 24 hours', () => {
      // Sweden: 2026-10-25 has 25 real hours. 2026-10-25 is a Sunday.
      expect(
        issues({
          isAllDay: true,
          startDate: '2026-10-25',
          endDate: '2026-10-25',
          repeatDays: ['Sunday'],
        }),
      ).toEqual({})
    })
    it('do not limit a one-off event to 24 hours', () => {
      expect(issues({ endDate: '2026-12-14', endTime: '18:00' })).toEqual({})
      expect(issues({ isAllDay: true, endDate: '2026-12-20' })).toEqual({})
    })
  })

  describe('repeatUntil', () => {
    it('is only allowed together with repeat days', () => {
      expect(issues({ repeatUntil: '2026-12-31' }).repeatUntil).toBe(
        'Välj veckodagar för att kunna ange ett slutdatum för upprepningen',
      )
      expect(issues({ repeatDays: ['Wednesday'], repeatUntil: '2026-12-31' })).toEqual({})
    })
    it('must not be before the start date', () => {
      const repeat: Partial<ScheduleEventFormValues> = { repeatDays: ['Wednesday'] }
      expect(issues({ ...repeat, repeatUntil: '2026-12-08' }).repeatUntil).toBe(
        'Upprepningen kan inte sluta före startdatumet',
      )
      expect(issues({ ...repeat, repeatUntil: '2026-12-09' })).toEqual({})
    })
    it('must be a date', () => {
      expect(issues({ repeatDays: ['Wednesday'], repeatUntil: 'snart' }).repeatUntil).toBe(
        'Ange ett giltigt datum',
      )
    })
  })

  it('reports every message in Swedish', () => {
    const messages = Object.values(
      issues({
        title: '',
        startDate: '',
        endDate: '',
        startTime: '',
        endTime: '',
        repeatDays: ['Monday'],
        repeatUntil: 'x',
      }),
    )
    expect(messages.length).toBeGreaterThan(3)
    for (const message of messages) expect(message).toMatch(/[åäö]|Ange|Högst/)
  })
})

describe('toEventBody', () => {
  it('builds a timed one-off event', () => {
    expect(toEventBody({ ...base, memberId: ids.erik })).toEqual({
      title: 'Tandläkare',
      memberId: ids.erik,
      start: '2026-12-09T09:00:00',
      end: '2026-12-09T10:00:00',
      isAllDay: false,
      repeatDays: [],
      repeatUntil: null,
    })
  })

  it('sends the whole household as a null member and trims the title', () => {
    expect(toEventBody({ ...base, title: ' Tandläkare ' })).toMatchObject({
      title: 'Tandläkare',
      memberId: null,
    })
  })

  it('builds an all-day event with 00:00 times and an exclusive end', () => {
    expect(
      toEventBody({
        ...base,
        isAllDay: true,
        startTime: '13:00',
        endTime: '14:00',
        endDate: '2026-12-11',
      }),
    ).toEqual({
      title: 'Tandläkare',
      memberId: null,
      start: '2026-12-09T00:00:00',
      end: '2026-12-12T00:00:00',
      isAllDay: true,
      repeatDays: [],
      repeatUntil: null,
    })
  })

  it('makes a single all-day date end at the next midnight, across a month end', () => {
    const body = toEventBody({
      ...base,
      isAllDay: true,
      startDate: '2026-12-31',
      endDate: '2026-12-31',
    })
    expect(body.start).toBe('2026-12-31T00:00:00')
    expect(body.end).toBe('2027-01-01T00:00:00')
  })

  it('builds a recurring event with English weekday names in week order', () => {
    expect(
      toEventBody({
        ...base,
        memberId: ids.mio,
        startDate: '2026-12-07',
        endDate: '2026-12-07',
        startTime: '17:00',
        endTime: '18:30',
        repeatDays: ['Wednesday', 'Monday'],
        repeatUntil: '2027-03-31',
      }),
    ).toEqual({
      title: 'Tandläkare',
      memberId: ids.mio,
      start: '2026-12-07T17:00:00',
      end: '2026-12-07T18:30:00',
      isAllDay: false,
      repeatDays: ['Monday', 'Wednesday'],
      repeatUntil: '2027-03-31',
    })
  })

  it('sends no repeatUntil without repeat days', () => {
    expect(toEventBody({ ...base, repeatUntil: '2027-03-31' }).repeatUntil).toBeNull()
  })

  it('never produces a Z or an offset', () => {
    const body = toEventBody({ ...base, startTime: '00:00', endTime: '23:59' })
    expect(body.start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
    expect(body.end).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  })
})

describe('fromEvent', () => {
  it('loads a timed event', () => {
    expect(fromEvent(scheduleEvents.dentist)).toEqual({
      ...base,
      memberId: ids.erik,
    })
  })

  it('turns an all-day event’s exclusive end into the inclusive last day', () => {
    expect(fromEvent(scheduleEvents.birthday)).toMatchObject({
      isAllDay: true,
      startDate: '2026-12-09',
      endDate: '2026-12-09',
      memberId: '',
    })
    expect(
      fromEvent({
        ...scheduleEvents.birthday,
        start: '2026-12-30T00:00:00',
        end: '2027-01-02T00:00:00',
      }),
    ).toMatchObject({ startDate: '2026-12-30', endDate: '2027-01-01' })
  })

  it('loads repeat days and the end date of the series', () => {
    expect(fromEvent({ ...scheduleEvents.football, repeatUntil: '2027-01-31' })).toMatchObject({
      repeatDays: ['Monday', 'Wednesday'],
      repeatUntil: '2027-01-31',
    })
  })

  it('round-trips through toEventBody', () => {
    for (const event of Object.values(scheduleEvents)) {
      const body = toEventBody(fromEvent(event))
      expect(body).toMatchObject({
        title: event.title,
        memberId: event.memberId,
        start: event.start,
        end: event.end,
        isAllDay: event.isAllDay,
        repeatDays: event.repeatDays,
        repeatUntil: event.repeatUntil,
      })
    }
  })
})

describe('emptyEventForm', () => {
  it('starts on the given day, 09:00–10:00, for the whole household', () => {
    expect(emptyEventForm(new Date(2026, 11, 9, 15, 30))).toEqual(base2)
  })
})

const base2: ScheduleEventFormValues = { ...base, title: '' }

describe('mapFieldErrors', () => {
  it('maps API keys to form fields, ignoring case, prefixes and indexes', () => {
    expect(
      mapFieldErrors({
        Title: ['Titeln är för lång.'],
        start: ['Ogiltig start.'],
        END: ['Ogiltigt slut.'],
        memberId: ['Okänd medlem.'],
        'request.RepeatDays[1]': ['Fel dag.'],
        repeatUntil: ['Fel datum.', 'Och mer.'],
      }),
    ).toEqual({
      fields: {
        title: 'Titeln är för lång.',
        startDate: 'Ogiltig start.',
        endDate: 'Ogiltigt slut.',
        memberId: 'Okänd medlem.',
        repeatDays: 'Fel dag.',
        repeatUntil: 'Fel datum. Och mer.',
      },
      hasUnmatched: false,
    })
  })

  it('reports keys that match no field', () => {
    expect(mapFieldErrors({ title: ['x'], other: ['y'] })).toEqual({
      fields: { title: 'x' },
      hasUnmatched: true,
    })
    expect(mapFieldErrors(undefined)).toEqual({ fields: {}, hasUnmatched: false })
  })
})
