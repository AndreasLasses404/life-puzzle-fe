import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { formatMoney } from '@/shared/domain/money'
import { API_BASE_URL, household, monthDec2026, monthDec2026Settled } from '@/test/msw/fixtures'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/msw/server'

const nov2026 = {
  ...monthDec2026Settled,
  id: '33333333-3333-4333-8333-333333333332',
  month: 11,
  foodBudget: 7000,
  settlement: { ...monthDec2026Settled.settlement, transfers: [] },
}
const jan2027 = {
  ...monthDec2026,
  id: '33333333-3333-4333-8333-333333333334',
  year: 2027,
  month: 1,
}

function renderMonth(ym = '2026-12', search = '') {
  return renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/${ym}${search}`,
  })
}

/** toHaveTextContent collapses non-breaking spaces, so the expected text must too. */
const money = (amount: number) => formatMoney(amount, 'SEK').replace(/\s/g, ' ')

const cards = () => screen.getAllByRole('link', { name: /20\d\d/ })

describe('All months view', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3))
  })
  afterEach(() => vi.useRealTimers())

  it('toggles on and off with the Alla månader button', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const toggle = await screen.findByRole('button', { name: 'Alla månader' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await screen.findByRole('heading', { name: 'Matkonto' })

    await userEvent.click(toggle)
    expect(await screen.findByText('Tryck på en månad för att öppna den')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alla månader' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.queryByRole('heading', { name: 'Matkonto' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lägg till' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Föregående månad' })).toBeNull()
    expect(screen.queryByLabelText('Matbudget per månad')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Alla månader' }))
    expect(await screen.findByRole('heading', { name: 'Matkonto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alla månader' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.queryByText('Tryck på en månad för att öppna den')).toBeNull()
  })

  it('lists months newest first even when the API returns oldest first', async () => {
    mockHouseholdData({ months: [nov2026, monthDec2026, jan2027] })
    renderMonth('2026-12', '?vy=alla')
    await screen.findByText('Tryck på en månad för att öppna den')
    expect(cards().map((c) => within(c).getByText(/20\d\d/).textContent)).toEqual([
      'januari 2027',
      'december 2026',
      'november 2026',
    ])
  })

  it('shows status pills, leftover, transfers and food account per card', async () => {
    mockHouseholdData({ months: [nov2026, monthDec2026] })
    renderMonth('2026-12', '?vy=alla')
    await screen.findByText('Tryck på en månad för att öppna den')
    const [dec, nov] = cards()
    expect(within(dec).getByText('Öppen')).toBeInTheDocument()
    expect(within(nov).getByText('Avräknad')).toBeInTheDocument()
    expect(within(nov).queryByText(/5 december/)).toBeNull()

    expect(within(dec).getByText('Alla behåller').nextSibling).toHaveTextContent(money(27430))
    expect(within(dec).getByText('Matkonto').nextSibling).toHaveTextContent(money(8000))
    expect(within(dec).getByText('Överföring').nextSibling).toHaveTextContent(
      `Anna → Erik ${money(1240)}`,
    )
    expect(within(nov).getByText('Överföring').nextSibling).toHaveTextContent('Ingen')
    expect(within(nov).getByText('Matkonto').nextSibling).toHaveTextContent(money(7000))
  })

  it('outlines the route month with aria-current and no other card', async () => {
    mockHouseholdData({ months: [nov2026, monthDec2026] })
    renderMonth('2026-11', '?vy=alla')
    await screen.findByText('Tryck på en månad för att öppna den')
    const [dec, nov] = cards()
    expect(nov).toHaveAttribute('aria-current', 'true')
    expect(nov.className).toContain('ring')
    expect(dec).not.toHaveAttribute('aria-current')
    expect(dec.className).not.toContain('ring')
  })

  it('opens the month normally when a card is clicked, and never fetches month details in the list', async () => {
    mockHouseholdData({ months: [nov2026, monthDec2026] })
    const detailRequests: string[] = []
    server.events.on('request:start', ({ request }) => {
      if (/\/months\/[^/?]+$/.test(new URL(request.url).pathname)) detailRequests.push(request.url)
    })
    renderMonth('2026-12', '?vy=alla')
    await screen.findByText('Tryck på en månad för att öppna den')
    expect(detailRequests).toEqual([])

    const nov = cards()[1]
    expect(nov).toHaveAttribute('href', `/hushall/${household.id}/ekonomi/manad/2026-11`)
    await userEvent.click(nov)
    expect(await screen.findByRole('heading', { name: 'november 2026' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Matkonto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alla månader' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    server.events.removeAllListeners()
  })

  it('shows an empty state when there are no months', async () => {
    mockHouseholdData({ months: [] })
    renderMonth('2026-12', '?vy=alla')
    expect(await screen.findByText('Inga månader än')).toBeInTheDocument()
    expect(screen.queryAllByRole('link', { name: /20\d\d/ })).toHaveLength(0)
  })

  it('shows ErrorRetry when the months list fails', async () => {
    mockHouseholdData({ months: [] })
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}/months`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    renderMonth('2026-12', '?vy=alla')
    expect(await screen.findByRole('button', { name: 'Försök igen' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  })
})
