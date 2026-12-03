import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useParams } from 'react-router-dom'
import { API_BASE_URL, household, ids } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { HomeRedirect } from './HomeRedirect'
import { setLastHouseholdId } from './lastHousehold'

const second = { ...household, id: '99999999-9999-4999-8999-999999999999', name: 'Stugan' }
const invitation = {
  id: '77777777-7777-4777-8777-777777777777',
  householdId: ids.household,
  householdName: 'Hemma',
  createdAtUtc: '2026-12-01T08:00:00Z',
}

function page<T>(items: T[]) {
  return { items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }
}

function mockHouseholds(items: unknown[], calls: string[] = []) {
  server.use(
    http.get(`${API_BASE_URL}/api/me/invitations`, () => {
      calls.push('GET invitations')
      return HttpResponse.json(page([]))
    }),
    http.get(`${API_BASE_URL}/api/households`, () => {
      calls.push('GET households')
      return HttpResponse.json(page(items))
    }),
  )
}

function Probe() {
  const { householdId, yearMonth } = useParams()
  return <p>{`/hushall/${householdId}/manad/${yearMonth}`}</p>
}

const routes = [
  { path: '/', element: <HomeRedirect /> },
  { path: '/hushall/:householdId/manad/:yearMonth', element: <Probe /> },
  { path: '/nytt-hushall', element: <h1>Nytt hushåll</h1> },
]

function renderHome() {
  return renderWithProviders(null, { routes, route: '/' })
}

describe('HomeRedirect', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3))
  })
  afterEach(() => vi.useRealTimers())

  it('accepts pending invitations before listing households', async () => {
    const calls: string[] = []
    server.use(
      http.get(`${API_BASE_URL}/api/me/invitations`, () => {
        calls.push('GET invitations')
        return HttpResponse.json(page([invitation]))
      }),
      http.post(`${API_BASE_URL}/api/me/invitations/${invitation.id}/acceptance`, () => {
        calls.push('POST acceptance')
        return new HttpResponse(null, { status: 204 })
      }),
      http.get(`${API_BASE_URL}/api/households`, () => {
        calls.push('GET households')
        return HttpResponse.json(page([household]))
      }),
    )
    renderHome()
    expect(await screen.findByText(`/hushall/${ids.household}/manad/2026-12`)).toBeInTheDocument()
    expect(calls).toEqual(['GET invitations', 'POST acceptance', 'GET households'])
  })

  it('still lists households when an acceptance fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    server.use(
      http.get(`${API_BASE_URL}/api/me/invitations`, () => HttpResponse.json(page([invitation]))),
      http.post(`${API_BASE_URL}/api/me/invitations/${invitation.id}/acceptance`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
      http.get(`${API_BASE_URL}/api/households`, () => HttpResponse.json(page([household]))),
    )
    renderHome()
    expect(await screen.findByText(`/hushall/${ids.household}/manad/2026-12`)).toBeInTheDocument()
    expect(warn).toHaveBeenCalled()
  })

  it("goes to the last used household's current month", async () => {
    mockHouseholds([household, second])
    setLastHouseholdId(second.id)
    renderHome()
    expect(await screen.findByText(`/hushall/${second.id}/manad/2026-12`)).toBeInTheDocument()
  })

  it("falls back to the first household when the stored id isn't in the list", async () => {
    mockHouseholds([household, second])
    setLastHouseholdId('00000000-0000-4000-8000-000000000000')
    renderHome()
    expect(await screen.findByText(`/hushall/${household.id}/manad/2026-12`)).toBeInTheDocument()
  })

  it('goes to /nytt-hushall when the user has no household', async () => {
    mockHouseholds([])
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Nytt hushåll' })).toBeInTheDocument()
  })

  it('still lists households when loading invitations fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    server.use(
      http.get(`${API_BASE_URL}/api/me/invitations`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
      http.get(`${API_BASE_URL}/api/households`, () => HttpResponse.json(page([household]))),
    )
    renderHome()
    expect(await screen.findByText(`/hushall/${household.id}/manad/2026-12`)).toBeInTheDocument()
  })

  it('shows an error with a retry button when listing households fails', async () => {
    let fail = true
    server.use(
      http.get(`${API_BASE_URL}/api/me/invitations`, () => HttpResponse.json(page([]))),
      http.get(`${API_BASE_URL}/api/households`, () =>
        fail
          ? HttpResponse.json({ status: 500 }, { status: 500 })
          : HttpResponse.json(page([household])),
      ),
    )
    renderHome()
    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Försök igen' }))
    expect(await screen.findByText(`/hushall/${household.id}/manad/2026-12`)).toBeInTheDocument()
  })
})
