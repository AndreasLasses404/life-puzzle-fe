import { getDefaultNormalizer, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { formatMoney } from '@/shared/domain/money'
import { household, monthDec2026, monthDec2026Settled } from '@/test/msw/fixtures'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { renderWithProviders } from '@/test/renderWithProviders'

const jan2027 = {
  ...monthDec2026,
  id: '33333333-3333-4333-8333-333333333334',
  year: 2027,
  month: 1,
}

function renderMonth(ym = '2026-12') {
  return renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/${ym}`,
  })
}

describe('MonthPage', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3))
  })
  afterEach(() => vi.useRealTimers())

  it('shows "december 2026" and the food budget line', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    expect(await screen.findByRole('heading', { name: 'december 2026' })).toBeInTheDocument()
    expect(
      await screen.findByRole('button', {
        name: `Matbudget ${formatMoney(8000, 'SEK')} · ${formatMoney(4000, 'SEK')} per person`,
      }),
    ).toBeInTheDocument()
  })

  it('opens on Utgifter with expenses newest first, each with member name and amount', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const panel = await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(screen.getByRole('tab', { name: 'Utgifter' })).toHaveAttribute('aria-selected', 'true')
    const items = within(panel).getAllByRole('listitem')
    expect(items.map((i) => i.textContent)).toEqual([
      `FörsäkringErik${formatMoney(900, 'SEK')}`,
      `ElAnna${formatMoney(1240, 'SEK')}`,
      `HyraErik${formatMoney(12000, 'SEK')}`,
    ])
  })

  it('Inkomster and Avräkning tabs show incomes and per-person settlement', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    await userEvent.click(screen.getByRole('tab', { name: 'Inkomster' }))
    const incomes = screen.getByRole('tabpanel', { name: 'Inkomster' })
    expect(
      within(incomes)
        .getAllByRole('listitem')
        .map((i) => i.textContent),
    ).toEqual([`LönAnna${formatMoney(35000, 'SEK')}`, `LönErik${formatMoney(42000, 'SEK')}`])
    await userEvent.click(screen.getByRole('tab', { name: 'Avräkning' }))
    const settlement = screen.getByRole('tabpanel', { name: 'Avräkning' })
    const erik = within(settlement).getByRole('group', { name: 'Dina pengar' })
    expect(within(erik).getByText('Inkomster').nextSibling).toHaveTextContent('42 000 kr')
    expect(within(erik).getByText('Utgifter').nextSibling).toHaveTextContent('12 900 kr')
    expect(within(erik).getByText('Till matkontot').nextSibling).toHaveTextContent('4 000 kr')
    expect(within(erik).getByText('Kvar').nextSibling).toHaveTextContent('25 100 kr')
    expect(within(erik).getByText('Kvar efter överföringar').nextSibling).toHaveTextContent(
      '26 340 kr',
    )
    expect(within(settlement).getByRole('group', { name: 'Anna' })).toBeInTheDocument()
    expect(within(settlement).queryByRole('group', { name: 'Erik' })).toBeNull()
    const cards = within(settlement).getAllByRole('group')
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual(['Dina pengar', 'Anna'])
    expect(within(settlement).getByText('Anna skickar dig')).toBeInTheDocument()
    expect(within(settlement).getByText('Till matkontot per person')).toBeInTheDocument()
  })

  it('shows the settlement summary on the Avräkning tab', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    await userEvent.click(screen.getByRole('tab', { name: 'Avräkning' }))
    const settlement = screen.getByRole('tabpanel', { name: 'Avräkning' })
    expect(
      within(settlement).getByRole('region', { name: 'Alla behåller i december' }),
    ).toBeInTheDocument()
  })

  it.each([
    ['New', 'Ny'],
    ['Open', 'Öppen'],
  ])('shows the %s status as "%s"', async (status, label) => {
    mockHouseholdData({ months: [{ ...monthDec2026, status }] })
    renderMonth()
    expect(await screen.findByText(label)).toBeInTheDocument()
  })

  describe('on a settled month', () => {
    beforeEach(() => mockHouseholdData({ months: [monthDec2026Settled] }))

    it('shows "Avräknad <date>"', async () => {
      renderMonth()
      expect(await screen.findByText('Avräknad 5 december')).toBeInTheDocument()
    })

    it('hides the edit controls', async () => {
      renderMonth()
      const panel = await screen.findByRole('tabpanel', { name: 'Utgifter' })
      expect(screen.queryByRole('button', { name: 'Lägg till' })).not.toBeInTheDocument()
      expect(within(panel).queryAllByRole('button')).toHaveLength(0)
      expect(within(panel).getAllByRole('listitem')).toHaveLength(3)
      await userEvent.click(screen.getByRole('tab', { name: 'Inkomster' }))
      const incomes = screen.getByRole('tabpanel', { name: 'Inkomster' })
      expect(within(incomes).queryAllByRole('button')).toHaveLength(0)
      expect(within(incomes).getAllByRole('listitem')).toHaveLength(2)
    })

    it('renders the food budget line as plain text', async () => {
      renderMonth()
      const text = `Matbudget ${formatMoney(8000, 'SEK')} · ${formatMoney(4000, 'SEK')} per person`
      const keepSpaces = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) }
      expect(await screen.findByText(text, keepSpaces)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: text })).not.toBeInTheDocument()
    })

    it('keeps the Avräkning tab and the transfer strip working', async () => {
      renderMonth()
      await userEvent.click(await screen.findByRole('button', { name: /Anna skickar dig/ }))
      expect(screen.getByRole('tab', { name: 'Avräkning' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      expect(screen.getByRole('group', { name: 'Dina pengar' })).toBeInTheDocument()
    })
  })

  it('has one layout only: no desktop columns', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(screen.queryByRole('region', { name: 'Utgifter' })).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Lägg till' })).toBeNull()
  })

  it('transfer strip shows the transfer; clicking it selects Avräkning', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const strip = await screen.findByRole('button', { name: /Anna skickar dig/ })
    expect(strip).toHaveTextContent('1 240 kr')
    await userEvent.click(strip)
    expect(screen.getByRole('tab', { name: 'Avräkning' })).toHaveAttribute('aria-selected', 'true')
  })

  it('pins the transfer strip just above the bottom bar', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const strip = await screen.findByRole('button', { name: /Anna skickar dig/ })
    const pinned = strip.closest('.fixed')
    expect(pinned).toHaveClass('bottom-(--bottom-nav-h)')
    // The bar's raised centre button sticks up 20px; the strip must end above it.
    expect(strip.parentElement).toHaveClass('pb-6')
    expect(pinned).not.toHaveClass('top-0')
  })

  it('‹ from 2027-01 navigates to 2026-12', async () => {
    mockHouseholdData({ months: [jan2027, monthDec2026] })
    renderMonth('2027-01')
    expect(await screen.findByRole('heading', { name: 'januari 2027' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Föregående månad' }))
    expect(await screen.findByRole('heading', { name: 'december 2026' })).toBeInTheDocument()
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
  })

  it('shows empty texts for a month without entries', async () => {
    mockHouseholdData({ months: [{ ...monthDec2026, incomes: [], expenses: [] }] })
    renderMonth()
    const expenses = await screen.findByRole('tabpanel', { name: 'Utgifter' })
    expect(within(expenses).getByText('Inga utgifter än')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Inkomster' }))
    const incomes = screen.getByRole('tabpanel', { name: 'Inkomster' })
    expect(within(incomes).getByText('Inga inkomster än')).toBeInTheDocument()
  })

  it('a month that does not exist shows "december 2026 finns inte än"', async () => {
    mockHouseholdData({ months: [] })
    renderMonth()
    expect(await screen.findByText('december 2026 finns inte än')).toBeInTheDocument()
  })

  it('old /hushall/:id/manad/:yearMonth URLs redirect into the Ekonomi section', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderWithProviders(null, {
      routes: appRoutes,
      route: `/hushall/${household.id}/manad/2026-12`,
    })
    expect(await screen.findByRole('heading', { name: 'december 2026' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Funktioner' }))
    const sheet = await screen.findByRole('dialog', { name: 'Funktioner' })
    expect(within(sheet).getByRole('link', { name: /Ekonomi/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('invalid param /manad/abc redirects to the current month', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth('abc')
    expect(await screen.findByRole('heading', { name: 'december 2026' })).toBeInTheDocument()
  })
})
