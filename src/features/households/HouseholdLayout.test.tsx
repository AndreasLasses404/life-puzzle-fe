import { fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Navigate, useParams } from 'react-router-dom'
import { CurrentMonthRedirect } from '@/features/months/CurrentMonthRedirect'
import { API_BASE_URL, household, ids, monthDec2026 } from '@/test/msw/fixtures'
import { page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { HouseholdLayout } from './HouseholdLayout'
import { getLastHouseholdId } from './lastHousehold'

const second = { ...household, id: '99999999-9999-4999-8999-999999999999', name: 'Stugan' }
const nov = { ...monthDec2026, id: '33333333-3333-4333-8333-333333333332', month: 11 }

function mock(households: unknown[] = [household], householdStatus = 200) {
  server.use(
    http.get(`${API_BASE_URL}/api/households`, () => HttpResponse.json(page(households))),
    http.get(`${API_BASE_URL}/api/households/${ids.household}`, () =>
      householdStatus === 200
        ? HttpResponse.json(household)
        : HttpResponse.json({ status: householdStatus }, { status: householdStatus }),
    ),
    http.get(`${API_BASE_URL}/api/households/${second.id}`, () => HttpResponse.json(second)),
    http.get(`${API_BASE_URL}/api/households/${second.id}/months`, () =>
      HttpResponse.json(page([])),
    ),
    http.get(`${API_BASE_URL}/api/households/${ids.household}/months`, () =>
      HttpResponse.json(page([monthDec2026, nov])),
    ),
  )
}

function Probe() {
  const { householdId, yearMonth } = useParams()
  return <p>{`probe /hushall/${householdId}/ekonomi/manad/${yearMonth ?? ''}`}</p>
}

const routes = [
  { path: '/', element: <h1>Hem</h1> },
  {
    path: '/hushall/:householdId',
    element: <HouseholdLayout />,
    children: [
      { index: true, element: <Navigate to="ekonomi" replace /> },
      {
        path: 'ekonomi',
        children: [
          { index: true, element: <CurrentMonthRedirect /> },
          { path: 'manad/:yearMonth', element: <Probe /> },
        ],
      },
      { path: 'installningar', element: <h2>Inställningar-sida</h2> },
    ],
  },
]

function renderLayout(auth = {}, route = `/hushall/${ids.household}/ekonomi/manad/2026-12`) {
  return renderWithProviders(null, { routes, route, auth })
}

describe('HouseholdLayout', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3))
  })
  afterEach(() => vi.useRealTimers())

  it('renders the page and the bottom bar', async () => {
    mock()
    renderLayout()
    expect(
      await screen.findByText(`probe /hushall/${ids.household}/ekonomi/manad/2026-12`),
    ).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Huvudmeny' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Öppna meny' })).not.toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(getLastHouseholdId()).toBe(ids.household)
  })

  it('opens the household root on the current month of Ekonomi', async () => {
    mock()
    renderLayout({}, `/hushall/${ids.household}`)
    expect(
      await screen.findByText(`probe /hushall/${ids.household}/ekonomi/manad/2026-12`),
    ).toBeInTheDocument()
  })

  it('navigates to / when the household returns 404', async () => {
    mock([household], 404)
    renderLayout()
    expect(await screen.findByRole('heading', { name: 'Hem' })).toBeInTheDocument()
  })

  it('shows an error with retry on other failures', async () => {
    mock([household], 500)
    renderLayout()
    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    expect(screen.getByRole('button', { name: 'Försök igen' })).toBeInTheDocument()
  })

  it('keeps the layout when a background refetch fails', async () => {
    mock()
    renderLayout()
    const nav = await screen.findByRole('navigation', { name: 'Huvudmeny' })
    expect(
      await screen.findByText(`probe /hushall/${ids.household}/ekonomi/manad/2026-12`),
    ).toBeInTheDocument()
    let requested = 0
    server.use(
      http.get(`${API_BASE_URL}/api/households/${ids.household}`, () => {
        requested += 1
        return HttpResponse.json({ status: 500 }, { status: 500 })
      }),
    )
    fireEvent(window, new Event('visibilitychange'))
    await waitFor(() => expect(requested).toBeGreaterThan(0))
    await new Promise((resolve) => setTimeout(resolve, 100)) // let the failed response settle
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(nav).toBeInTheDocument()
    expect(
      screen.getByText(`probe /hushall/${ids.household}/ekonomi/manad/2026-12`),
    ).toBeInTheDocument()
  })
})
