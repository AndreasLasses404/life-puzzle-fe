import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import {
  API_BASE_URL,
  household,
  ids,
  monthDec2026,
  monthDec2026Settled,
} from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const base = `${API_BASE_URL}/api/households/${household.id}/months`
const janId = '66666666-6666-4666-8666-666666666666'

const decList = {
  id: monthDec2026.id,
  householdId: monthDec2026.householdId,
  year: monthDec2026.year,
  month: monthDec2026.month,
  foodBudget: monthDec2026.foodBudget,
  participantIds: monthDec2026.participantIds,
  status: monthDec2026.status,
  createdAtUtc: monthDec2026.createdAtUtc,
  updatedAtUtc: monthDec2026.updatedAtUtc,
}
const jan2027 = {
  ...decList,
  id: janId,
  year: 2027,
  month: 1,
  status: 'New',
  copiedFromMonthId: ids.monthDec2026,
  createdAtUtc: '2027-01-01T00:00:00Z',
}
const jan2027Detail = {
  ...monthDec2026,
  ...jan2027,
  incomes: monthDec2026.incomes.map((e) => ({ ...e, id: `i-${e.id}`, monthId: janId })),
  expenses: monthDec2026.expenses.map((e) => ({ ...e, id: `e-${e.id}`, monthId: janId })),
}

type Next = 'created' | 'alreadyExists' | 'noPrevious' | 'badRequest'

/**
 * Dec 2026 exists. `existsOnServer` makes the first list GET miss Jan 2027 although the server
 * has it, so only a refetch reveals it.
 */
function mockBackend({ existsOnServer = false, next = 'created' as Next } = {}) {
  mockHouseholdData({ months: [] })
  const requests: string[] = []
  const nextBodies: string[] = []
  let created = existsOnServer
  let listGets = 0
  server.use(
    http.get(`${base}/${ids.monthDec2026}`, () => HttpResponse.json(monthDec2026)),
    http.get(`${base}/${janId}`, () => HttpResponse.json(jan2027Detail)),
    http.get(base, () => {
      listGets++
      const visible = created && (listGets > 1 || !existsOnServer)
      return HttpResponse.json(page([...(visible ? [jan2027] : []), decList]))
    }),
    http.post(`${base}/next`, async ({ request }) => {
      requests.push('POST /months/next')
      nextBodies.push(await request.text())
      if (next === 'alreadyExists') {
        created = true
        return HttpResponse.json({ status: 409, errorCode: 'Month.AlreadyExists' }, { status: 409 })
      }
      if (next === 'noPrevious')
        return HttpResponse.json(
          { status: 409, errorCode: 'Month.NoPreviousMonth' },
          { status: 409 },
        )
      if (next === 'badRequest') return HttpResponse.json({ status: 400 }, { status: 400 })
      created = true
      return HttpResponse.json(jan2027, { status: 201 })
    }),
    http.post(base, () => {
      requests.push('POST /months')
      return HttpResponse.json({ status: 500 }, { status: 500 })
    }),
  )
  return { requests, nextBodies }
}

function open(ym: string) {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/${ym}`,
  })
}

const NEW_MONTH = { name: '+ Ny månad' }

describe('"+ Ny månad" button', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('creates latest + 1 with one bodyless POST and opens it with the copied entries', async () => {
    const backend = mockBackend()
    open('2026-12')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    expect(await screen.findByRole('heading', { name: 'januari 2027' })).toBeInTheDocument()
    const panel = await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(within(panel).getByText('Hyra')).toBeInTheDocument()
    expect(backend.requests).toEqual(['POST /months/next'])
    expect(backend.nextBodies).toEqual([''])
    expect(screen.getByRole('button', NEW_MONTH)).toBeEnabled()
  })

  it('is shown also when the viewed month does not exist', async () => {
    mockBackend()
    open('2026-10')
    expect(await screen.findByRole('button', NEW_MONTH)).toBeInTheDocument()
  })

  it('refetches the list first and targets latest + 1 of the fresh list, not of the stale one', async () => {
    // The page loaded a list ending in December; the refetch reveals January, so the target is February.
    const backend = mockBackend({ existsOnServer: true, next: 'alreadyExists' })
    open('2026-12')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    expect(await screen.findByRole('heading', { name: 'februari 2027' })).toBeInTheDocument()
    expect(backend.requests).toEqual(['POST /months/next'])
  })

  it('409 Month.AlreadyExists shows no error and opens latest + 1', async () => {
    mockBackend({ next: 'alreadyExists' })
    open('2026-12')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    expect(await screen.findByRole('heading', { name: 'januari 2027' })).toBeInTheDocument()
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('with no months at all it sends no POST and opens the current month', async () => {
    mockHouseholdData({ months: [] })
    const posts: string[] = []
    server.use(
      http.post(`${base}/next`, () => {
        posts.push('next')
        return HttpResponse.json({ status: 500 }, { status: 500 })
      }),
    )
    open('2026-10')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    expect(await screen.findByRole('heading', { name: 'januari 2027' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Skapa januari' })).toBeInTheDocument()
    expect(posts).toEqual([])
  })

  it('409 Month.NoPreviousMonth shows its message and the button is enabled again', async () => {
    mockBackend({ next: 'noPrevious' })
    open('2026-12')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    expect(
      await screen.findByText('Det finns ingen tidigare månad att kopiera från.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'december 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', NEW_MONTH)).toBeEnabled()
  })

  it('any other error is shown and the button is enabled again', async () => {
    mockBackend({ next: 'badRequest' })
    open('2026-12')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    await waitFor(() => expect(screen.getByRole('button', NEW_MONTH)).toBeEnabled())
  })

  it('is disabled while the request is pending', async () => {
    mockBackend()
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.post(`${base}/next`, async () => {
        await gate
        return HttpResponse.json(jan2027, { status: 201 })
      }),
    )
    open('2026-12')
    await userEvent.click(await screen.findByRole('button', NEW_MONTH))
    await waitFor(() => expect(screen.getByRole('button', NEW_MONTH)).toBeDisabled())
    release()
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'januari 2027' })).toBeInTheDocument(),
    )
  })
})

describe('copied-from note', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const janMonth = (extra: Record<string, unknown>) => ({ ...jan2027Detail, ...extra })

  it('names the month it was copied from', async () => {
    mockHouseholdData({ months: [monthDec2026, janMonth({})] })
    open('2027-01')
    expect(
      await screen.findByText('Kopierad från december. Uppdatera det som har ändrats.'),
    ).toBeInTheDocument()
  })

  it('falls back when the source month is not in the list', async () => {
    mockHouseholdData({
      months: [janMonth({ copiedFromMonthId: '77777777-7777-4777-8777-777777777777' })],
    })
    open('2027-01')
    expect(
      await screen.findByText('Kopierad från en tidigare månad. Uppdatera det som har ändrats.'),
    ).toBeInTheDocument()
  })

  it('is hidden for a month that was not copied', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    open('2026-12')
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(screen.queryByText(/Kopierad från/)).not.toBeInTheDocument()
  })

  it('is hidden when copiedFromMonthId is null', async () => {
    mockHouseholdData({ months: [monthDec2026, janMonth({ copiedFromMonthId: null })] })
    open('2027-01')
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(screen.queryByText(/Kopierad från/)).not.toBeInTheDocument()
  })

  it('is hidden for a settled month', async () => {
    mockHouseholdData({
      months: [
        monthDec2026,
        janMonth({ status: 'Settled', settledAtUtc: monthDec2026Settled.settledAtUtc }),
      ],
    })
    open('2027-01')
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(screen.queryByText(/Kopierad från/)).not.toBeInTheDocument()
  })
})
