import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { API_BASE_URL, ids, monthDec2026, monthDec2026Settled } from '@/test/msw/fixtures'
import { page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { createProviders } from '@/test/renderWithProviders'
import { useMonthDetail } from './useMonthDetail'
import { useSetMonthStatus } from './useSetMonthStatus'

const monthUrl = `${API_BASE_URL}/api/households/${ids.household}/months/${ids.monthDec2026}`

describe('useSetMonthStatus', () => {
  it('PUTs the status and refetches the month afterwards', async () => {
    const bodies: unknown[] = []
    let current: typeof monthDec2026 | typeof monthDec2026Settled = monthDec2026
    let detailGets = 0
    server.use(
      http.get(monthUrl, () => {
        detailGets++
        return HttpResponse.json(current)
      }),
      http.get(`${API_BASE_URL}/api/households/${ids.household}/months`, () =>
        HttpResponse.json(page([current])),
      ),
      http.put(`${monthUrl}/status`, async ({ request }) => {
        bodies.push(await request.json())
        current = monthDec2026Settled
        return HttpResponse.json(current)
      }),
    )
    const queryClient = createQueryClient({ queryRetry: 0 })
    const { result } = renderHook(
      () => ({
        detail: useMonthDetail(ids.household, ids.monthDec2026),
        set: useSetMonthStatus(ids.household, ids.monthDec2026),
      }),
      { wrapper: createProviders({ queryClient }) },
    )
    await waitFor(() => expect(result.current.detail.data?.status).toBe('Open'))
    expect(detailGets).toBe(1)

    act(() => result.current.set.mutate('Settled'))
    await waitFor(() => expect(result.current.set.isSuccess).toBe(true))
    expect(bodies).toEqual([{ status: 'Settled' }])
    await waitFor(() => expect(result.current.detail.data?.status).toBe('Settled'))
    expect(detailGets).toBe(2)
  })
})
