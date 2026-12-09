import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import { API_BASE_URL, ids, scheduleEvents } from '@/test/msw/fixtures'
import { mockScheduleData } from '@/test/msw/scheduleHandlers'
import { server } from '@/test/msw/server'
import { createProviders } from '@/test/renderWithProviders'
import { scheduleKeys } from './scheduleKeys'
import { useCreateScheduleEvent, useDeleteScheduleEvent } from './useScheduleEventMutations'
import { useScheduleOccurrences, useWeekOccurrences } from './useScheduleOccurrences'

const url = `${API_BASE_URL}/api/households/${ids.household}/schedule-events`

const occurrence = (n: number): ScheduleOccurrenceResponse => ({
  scheduleEventId: `ffffffff-ffff-4fff-8fff-${String(n).padStart(12, '0')}`,
  title: `Händelse ${n}`,
  memberId: null,
  isAllDay: false,
  start: '2026-12-09T09:00:00',
  end: '2026-12-09T10:00:00',
  isRecurring: false,
})

describe('useScheduleOccurrences', () => {
  it('requests every page until the last and returns all items combined', async () => {
    const pages = [[occurrence(1), occurrence(2)], [occurrence(3)]]
    const requested: URLSearchParams[] = []
    server.use(
      http.get(url, ({ request }) => {
        const params = new URL(request.url).searchParams
        requested.push(params)
        const page = Number(params.get('page'))
        return HttpResponse.json({
          items: pages[page - 1],
          page,
          pageSize: 2,
          totalCount: 3,
          totalPages: 2,
        })
      }),
    )
    const { result } = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-12-07', '2026-12-13'),
      {
        wrapper: createProviders(),
      },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((o) => o.title)).toEqual([
      'Händelse 1',
      'Händelse 2',
      'Händelse 3',
    ])
    expect(requested.map((p) => p.get('page'))).toEqual(['1', '2'])
    expect(requested[0].get('from')).toBe('2026-12-07')
    expect(requested[0].get('to')).toBe('2026-12-13')
    expect(requested[0].get('pageSize')).toBe('100')
  })

  it('makes a single request when there is one page', async () => {
    const { listRequests } = mockScheduleData([scheduleEvents.dentist])
    const { result } = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-12-07', '2026-12-13'),
      {
        wrapper: createProviders(),
      },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(listRequests).toHaveLength(1)
    expect(result.current.data).toHaveLength(1)
  })

  it('keys the query by household, from and to', () => {
    expect(scheduleKeys.occurrences('h1', '2026-12-07', '2026-12-13')).toEqual(
      expect.arrayContaining(['h1', '2026-12-07', '2026-12-13']),
    )
    expect(scheduleKeys.occurrences('h1', '2026-12-07', '2026-12-13')).not.toEqual(
      scheduleKeys.occurrences('h1', '2026-12-14', '2026-12-20'),
    )
    // Every schedule key starts with `all`, so one invalidation reaches them.
    const all = scheduleKeys.all('h1')
    expect(scheduleKeys.occurrences('h1', 'a', 'b').slice(0, all.length)).toEqual(all)
    expect(scheduleKeys.event('h1', 'e').slice(0, all.length)).toEqual(all)
  })

  it('refuses a range wider than 62 days without calling the backend', async () => {
    const { listRequests } = mockScheduleData()
    const { result } = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-01-01', '2026-03-05'),
      {
        wrapper: createProviders({ queryClient: createQueryClient({ queryRetry: 0 }) }),
      },
    )
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(listRequests).toHaveLength(0)
  })

  it('accepts exactly 62 days', async () => {
    const { listRequests } = mockScheduleData()
    const { result } = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-01-01', '2026-03-03'),
      {
        wrapper: createProviders(),
      },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(listRequests).toHaveLength(1)
  })
})

describe('useWeekOccurrences', () => {
  it('requests Monday to Sunday of the week the date is in', async () => {
    const { listRequests } = mockScheduleData()
    const { result } = renderHook(() => useWeekOccurrences(ids.household, new Date(2026, 11, 9)), {
      wrapper: createProviders(),
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(listRequests[0].searchParams.get('from')).toBe('2026-12-07')
    expect(listRequests[0].searchParams.get('to')).toBe('2026-12-13')
  })

  it('keeps the same query for other days of the same week', async () => {
    const { listRequests } = mockScheduleData()
    const { result, rerender } = renderHook(
      ({ day }) => useWeekOccurrences(ids.household, new Date(2026, 11, day)),
      { wrapper: createProviders(), initialProps: { day: 7 } },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    rerender({ day: 13 })
    expect(result.current.isSuccess).toBe(true)
    expect(listRequests).toHaveLength(1)
    rerender({ day: 14 })
    await waitFor(() => expect(listRequests).toHaveLength(2))
    expect(listRequests[1].searchParams.get('from')).toBe('2026-12-14')
  })
})

describe('schedule mutations', () => {
  it('invalidate every schedule query of the household when they settle', async () => {
    const { events } = mockScheduleData([scheduleEvents.dentist])
    const queryClient = createQueryClient({ queryRetry: 0 })
    const wrapper = createProviders({ queryClient })
    const week = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-12-07', '2026-12-13'),
      { wrapper },
    )
    const other = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-12-14', '2026-12-20'),
      { wrapper },
    )
    await waitFor(() => expect(week.result.current.data).toHaveLength(1))
    await waitFor(() => expect(other.result.current.isSuccess).toBe(true))

    const create = renderHook(() => useCreateScheduleEvent(ids.household), { wrapper })
    act(() =>
      create.result.current.mutate({
        title: 'Ny',
        memberId: null,
        start: '2026-12-10T09:00:00',
        end: '2026-12-10T10:00:00',
        isAllDay: false,
        repeatDays: [],
        repeatUntil: null,
      }),
    )
    await waitFor(() => expect(week.result.current.data).toHaveLength(2))
    expect(events).toHaveLength(2)

    const remove = renderHook(() => useDeleteScheduleEvent(ids.household), { wrapper })
    act(() => remove.result.current.mutate(scheduleEvents.dentist.id))
    await waitFor(() => expect(week.result.current.data).toHaveLength(1))
    expect(queryClient.isFetching({ queryKey: scheduleKeys.all(ids.household) })).toBe(0)
  })

  it('invalidate also when the request fails', async () => {
    const { listRequests } = mockScheduleData()
    const wrapper = createProviders()
    const week = renderHook(
      () => useScheduleOccurrences(ids.household, '2026-12-07', '2026-12-13'),
      { wrapper },
    )
    await waitFor(() => expect(week.result.current.isSuccess).toBe(true))
    const remove = renderHook(() => useDeleteScheduleEvent(ids.household), { wrapper })
    act(() => remove.result.current.mutate('does-not-exist'))
    await waitFor(() => expect(remove.result.current.isError).toBe(true))
    await waitFor(() => expect(listRequests).toHaveLength(2))
  })
})
