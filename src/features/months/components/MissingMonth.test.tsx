import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { API_BASE_URL, household, ids, monthDec2026 } from '@/test/msw/fixtures'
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

interface Backend {
  requests: string[]
  nextBodies: string[]
}

/**
 * Dec 2026 exists. `existsOnServer` makes the first list GET (the page's own load) miss Jan 2027
 * although the server has it, so only a refetch reveals it. `next` decides the response of POST /months/next.
 */
function mockBackend({
  existsOnServer = false,
  next = 'created',
}: {
  existsOnServer?: boolean
  next?: 'created' | 'alreadyExists' | 'noPrevious' | 'badRequest'
} = {}): Backend {
  mockHouseholdData({ months: [] })
  const backend: Backend = { requests: [], nextBodies: [] }
  let created = existsOnServer
  let listGets = 0
  server.use(
    http.get(`${base}/${ids.monthDec2026}`, () => HttpResponse.json(monthDec2026)),
    http.get(`${base}/${janId}`, () => HttpResponse.json(jan2027Detail)),
    http.get(base, () => {
      listGets++
      // The first GET is the page's own load: the "stale" list the user saw.
      const visible = created && (listGets > 1 || !existsOnServer)
      return HttpResponse.json(page([...(visible ? [jan2027] : []), decList]))
    }),
    http.post(`${base}/next`, async ({ request }) => {
      backend.requests.push('POST /months/next')
      backend.nextBodies.push(await request.text())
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
      backend.requests.push('POST /months')
      return HttpResponse.json({ status: 500 }, { status: 500 })
    }),
    http.post(`${base}/:monthId/:kind`, ({ request }) => {
      backend.requests.push(`POST ${new URL(request.url).pathname}`)
      return HttpResponse.json({ status: 500 }, { status: 500 })
    }),
  )
  return backend
}

function open(ym: string) {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/${ym}`,
  })
}

describe('MissingMonth', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('latest + 1: "Skapa januari" sends one bodyless POST /months/next and shows the copied month', async () => {
    const backend = mockBackend()
    open('2027-01')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa januari' }))
    const panel = await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(within(panel).getByText('Hyra')).toBeInTheDocument()
    expect(backend.requests).toEqual(['POST /months/next'])
    expect(backend.nextBodies).toEqual([''])
  })

  it('latest + 1 also offers "Skapa tom månad", which opens the plain form', async () => {
    const backend = mockBackend()
    open('2027-01')
    await screen.findByRole('button', { name: 'Skapa januari' })
    await userEvent.click(screen.getByRole('button', { name: 'Skapa tom månad' }))
    expect(await screen.findByRole('heading', { name: 'Skapa januari 2027' })).toBeInTheDocument()
    expect(screen.getByLabelText('Matbudget')).toHaveValue('8000')
    expect(backend.requests).toEqual([])
  })

  it('refetches the list first and does not call /months/next when ym already exists', async () => {
    const backend = mockBackend({ existsOnServer: true })
    open('2027-01')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa januari' }))
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(backend.requests).toEqual([])
  })

  it('a gap after the latest month opens the plain form directly and never offers /months/next', async () => {
    const backend = mockBackend()
    open('2027-02')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa februari' }))
    expect(await screen.findByRole('heading', { name: 'Skapa februari 2027' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skapa tom månad' })).not.toBeInTheDocument()
    expect(backend.requests).toEqual([])
  })

  it('409 Month.AlreadyExists shows the existing month', async () => {
    const backend = mockBackend({ next: 'alreadyExists' })
    open('2027-01')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa januari' }))
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(backend.requests).toEqual(['POST /months/next'])
  })

  it('409 Month.NoPreviousMonth shows its Swedish message and the button is usable again', async () => {
    mockBackend({ next: 'noPrevious' })
    open('2027-01')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa januari' }))
    expect(
      await screen.findByText('Det finns ingen tidigare månad att kopiera från.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Skapa januari' })).toBeEnabled()
  })

  it('any other error is shown and the button is usable again', async () => {
    mockBackend({ next: 'badRequest' })
    open('2027-01')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa januari' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    expect(screen.getByRole('button', { name: 'Skapa januari' })).toBeEnabled()
  })

  it('a month earlier than the latest opens the plain form directly', async () => {
    const backend = mockBackend()
    open('2026-10')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa oktober' }))
    expect(await screen.findByRole('heading', { name: 'Skapa oktober 2026' })).toBeInTheDocument()
    expect(screen.getByLabelText('Matbudget')).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Skapa tom månad' })).not.toBeInTheDocument()
    expect(backend.requests).toEqual([])
  })

  it('with no months at all the plain form opens directly', async () => {
    mockHouseholdData({ months: [] })
    open('2027-01')
    await userEvent.click(await screen.findByRole('button', { name: 'Skapa januari' }))
    expect(await screen.findByRole('heading', { name: 'Skapa januari 2027' })).toBeInTheDocument()
  })
})
