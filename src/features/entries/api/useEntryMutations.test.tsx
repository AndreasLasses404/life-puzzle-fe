import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { useMonthDetail } from '@/features/months/api/useMonthDetail'
import { API_BASE_URL, ids, monthDec2026, monthDec2026Settled } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { createProviders } from '@/test/renderWithProviders'
import { useCreateEntry } from './useEntryMutations'

const monthUrl = `${API_BASE_URL}/api/households/${ids.household}/months/${ids.monthDec2026}`

describe('entry mutations', () => {
  it('refetch the month when the API answers 409 Month.Settled', async () => {
    let current: typeof monthDec2026 | typeof monthDec2026Settled = monthDec2026
    server.use(
      http.get(monthUrl, () => HttpResponse.json(current)),
      http.post(`${monthUrl}/expenses`, () => {
        current = monthDec2026Settled
        return HttpResponse.json({ status: 409, errorCode: 'Month.Settled' }, { status: 409 })
      }),
    )
    const { result } = renderHook(
      () => ({
        detail: useMonthDetail(ids.household, ids.monthDec2026),
        create: useCreateEntry(ids.household, ids.monthDec2026),
      }),
      { wrapper: createProviders({ queryClient: createQueryClient({ queryRetry: 0 }) }) },
    )
    await waitFor(() => expect(result.current.detail.data?.status).toBe('Open'))

    act(() =>
      result.current.create.mutate({
        kind: 'expense',
        memberId: ids.erik,
        description: 'Internet',
        amount: 450,
      }),
    )
    await waitFor(() => expect(result.current.create.isError).toBe(true))
    await waitFor(() => expect(result.current.detail.data?.status).toBe('Settled'))
  })
})
