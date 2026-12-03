import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useParams } from 'react-router-dom'
import { API_BASE_URL, household, ids, monthDec2026 } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { HouseholdLayout } from './HouseholdLayout'
import { getLastHouseholdId } from './lastHousehold'

const second = { ...household, id: '99999999-9999-4999-8999-999999999999', name: 'Stugan' }
const nov = { ...monthDec2026, id: '33333333-3333-4333-8333-333333333332', month: 11 }

function page<T>(items: T[]) {
  return { items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }
}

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
  return <p>{`probe /hushall/${householdId}/manad/${yearMonth ?? ''}`}</p>
}

const routes = [
  { path: '/', element: <h1>Hem</h1> },
  {
    path: '/hushall/:householdId',
    element: <HouseholdLayout />,
    children: [
      { path: 'manad/:yearMonth', element: <Probe /> },
      { path: 'installningar', element: <h2>Inställningar-sida</h2> },
    ],
  },
]

function renderLayout(auth = {}) {
  return renderWithProviders(null, {
    routes,
    route: `/hushall/${ids.household}/manad/2026-12`,
    auth,
  })
}

describe('HouseholdLayout', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3))
  })
  afterEach(() => vi.useRealTimers())

  it('shows the household name and a link to Inställningar', async () => {
    mock()
    renderLayout()
    const header = await screen.findByRole('banner')
    await userEvent.click(await within(header).findByRole('button', { name: 'Hemma' }))
    expect(await screen.findByRole('menuitem', { name: 'Inställningar' })).toHaveAttribute(
      'href',
      `/hushall/${ids.household}/installningar`,
    )
    const nav = screen.getByRole('navigation', { hidden: true, name: 'Hushåll' })
    expect(within(nav).getByRole('link', { name: 'Inställningar', hidden: true })).toHaveAttribute(
      'href',
      `/hushall/${ids.household}/installningar`,
    )
    expect(getLastHouseholdId()).toBe(ids.household)
  })

  it('lists months newest first in the sidebar, linking to /hushall/:id/manad/YYYY-MM', async () => {
    mock()
    renderLayout()
    const nav = await screen.findByRole('navigation', { hidden: true, name: 'Hushåll' })
    const dec = await within(nav).findByRole('link', { name: 'December 2026', hidden: true })
    const links = within(nav).getAllByRole('link', { hidden: true })
    expect(links.map((l) => l.textContent)).toEqual([
      'December 2026',
      'November 2026',
      'Inställningar',
    ])
    expect(dec).toHaveAttribute('href', `/hushall/${ids.household}/manad/2026-12`)
    expect(dec).toHaveAttribute('aria-current', 'page')
    expect(links[1]).toHaveAttribute('href', `/hushall/${ids.household}/manad/2026-11`)
    expect(links[1]).not.toHaveAttribute('aria-current')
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
    const header = await screen.findByRole('banner')
    expect(await within(header).findByRole('button', { name: 'Hemma' })).toBeInTheDocument()
    expect(
      await screen.findByText(`probe /hushall/${ids.household}/manad/2026-12`),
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
    expect(within(header).getByRole('button', { name: 'Hemma' })).toBeInTheDocument()
    expect(screen.getByText(`probe /hushall/${ids.household}/manad/2026-12`)).toBeInTheDocument()
  })

  it("switcher lists the user's households and navigates to the chosen one's current month", async () => {
    mock([household, second])
    renderLayout()
    const header = await screen.findByRole('banner')
    await userEvent.click(await within(header).findByRole('button', { name: 'Hemma' }))
    expect(await screen.findByRole('menuitem', { name: 'Hemma' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await userEvent.click(screen.getByRole('menuitem', { name: 'Stugan' }))
    expect(await screen.findByText(`probe /hushall/${second.id}/manad/2026-12`)).toBeInTheDocument()
  })

  it('Logga ut calls signOut', async () => {
    mock()
    const signOut = vi.fn().mockResolvedValue(undefined)
    renderLayout({ signOut })
    const header = await screen.findByRole('banner')
    await userEvent.click(await within(header).findByRole('button', { name: 'Erik' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Logga ut' }))
    expect(signOut).toHaveBeenCalledOnce()
  })
})
