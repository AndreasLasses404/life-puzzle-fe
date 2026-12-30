import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { formatMoney } from '@/shared/domain/money'
import { household, ids, monthDec2026, monthDec2026Settled } from '@/test/msw/fixtures'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { renderWithProviders } from '@/test/renderWithProviders'

const jan2027 = {
  ...monthDec2026,
  id: '33333333-3333-4333-8333-333333333334',
  year: 2027,
  month: 1,
}

/** Amounts are formatted with non-breaking spaces; the DOM matchers collapse them. */
const sek = (amount: number) => formatMoney(amount, 'SEK').replace(/\s+/g, ' ')
const text = (element: HTMLElement) => (element.textContent ?? '').replace(/\s+/g, ' ')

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

  it('has the page header, the month stepper and the four cards, top to bottom', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    expect(await screen.findByRole('heading', { level: 1, name: 'Ekonomi' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'december 2026' })).toBeInTheDocument()
    expect(await screen.findByText('2 personer delar')).toBeInTheDocument()
    await screen.findByRole('heading', { name: 'Matkonto' })
    const found = [
      screen.getByRole('heading', { name: 'Ekonomi' }),
      screen.getByRole('heading', { name: 'december 2026' }),
      screen.getByRole('region', { name: 'Alla behåller i december' }),
      screen.getByRole('region', { name: 'Matkonto' }),
      screen.getByRole('region', { name: 'Dina pengar' }),
      screen.getByRole('region', { name: 'Resten av hushållet' }),
    ]
    found.slice(1).forEach((element, i) => {
      expect(found[i]!.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })
  })

  it('says "1 person delar" for a single participant', async () => {
    mockHouseholdData({ months: [{ ...monthDec2026, participantIds: [ids.erik] }] })
    renderMonth()
    expect(await screen.findByText('1 person delar')).toBeInTheDocument()
  })

  it('shows no subtitle before the month has loaded', () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    expect(screen.queryByText(/delar$/)).toBeNull()
  })

  it('has no tabs, no pinned "Lägg till" button and no transfer strip', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    await screen.findByRole('heading', { name: 'Matkonto' })
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.queryByRole('tabpanel')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lägg till' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Anna skickar dig/ })).toBeNull()
  })

  it('the summary card shows what everyone keeps, the transfer and the food share', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const summary = await screen.findByRole('region', { name: 'Alla behåller i december' })
    expect(within(summary).getByText(sek(27430))).toBeInTheDocument()
    const transfer = within(summary).getByText('Anna skickar dig').closest('li') as HTMLElement
    expect(within(transfer).getByText(sek(1240))).toBeInTheDocument()
    const food = within(summary).getByText('Alla skickar till matkontot').closest('li')
    expect(within(food as HTMLElement).getByText(sek(4000))).toBeInTheDocument()
  })

  it('the summary card says so when there is nothing to transfer', async () => {
    mockHouseholdData({
      months: [{ ...monthDec2026, settlement: { ...monthDec2026.settlement, transfers: [] } }],
    })
    renderMonth()
    expect(await screen.findByText('Redan jämnt, ingen överföring mellan er')).toBeInTheDocument()
  })

  it('the Matkonto card shows the food budget and how it is split', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const card = await screen.findByRole('region', { name: 'Matkonto' })
    expect(within(card).getByText('Gemensamt konto')).toBeInTheDocument()
    expect(within(card).getByLabelText('Matbudget per månad')).toHaveValue('8000')
    expect(within(card).getByText(`Delas lika: ${sek(4000)} var, 2 personer`)).toBeInTheDocument()
  })

  it('"Dina pengar" shows the income, the total and each expense of the caller only', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const card = await screen.findByRole('region', { name: 'Dina pengar' })
    expect(within(card).getByLabelText('Månadsinkomst efter skatt')).toHaveValue('42000')
    expect(text(within(card).getByRole('heading', { name: 'Dina utgifter' }).parentElement!)).toBe(
      `Dina utgifter${sek(12900)}`,
    )
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((i) => text(i)),
    ).toEqual([`Hyra${sek(12000)}`, `Försäkring${sek(900)}`])
    expect(within(card).getByRole('button', { name: 'Ta bort Hyra' })).toBeInTheDocument()
    expect(within(card).queryByText('El')).toBeNull()
    expect(within(card).getByLabelText('Utgift')).toHaveAttribute(
      'placeholder',
      'Utgift, t.ex. Gym',
    )
    expect(within(card).getByRole('button', { name: 'Lägg till utgift' })).toBeInTheDocument()
  })

  it('"Resten av hushållet" lists the other participants read-only with their totals', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    renderMonth()
    const card = await screen.findByRole('region', { name: 'Resten av hushållet' })
    const rows = within(card).getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(text(rows[0]!)).toBe(`AAnnaInkomst ${sek(35000)} · Utgifter ${sek(1240)}`)
    expect(within(card).queryAllByRole('button')).toHaveLength(0)
    expect(within(card).queryAllByRole('textbox')).toHaveLength(0)
    expect(
      within(card).getByText(
        'Var och en lägger in sina egna inkomster och utgifter från sitt konto.',
      ),
    ).toBeInTheDocument()
  })

  it('hides "Resten av hushållet" when nobody else is left', async () => {
    mockHouseholdData({
      months: [
        {
          ...monthDec2026,
          participantIds: [ids.erik],
          settlement: {
            ...monthDec2026.settlement,
            members: monthDec2026.settlement.members.slice(0, 1),
          },
        },
      ],
    })
    renderMonth()
    await screen.findByRole('region', { name: 'Dina pengar' })
    expect(screen.queryByRole('region', { name: 'Resten av hushållet' })).toBeNull()
  })

  it('hides "Dina pengar" when the caller does not take part in the month', async () => {
    mockHouseholdData({ months: [{ ...monthDec2026, participantIds: [ids.anna] }] })
    renderMonth()
    await screen.findByRole('region', { name: 'Matkonto' })
    expect(screen.queryByRole('region', { name: 'Dina pengar' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Resten av hushållet' })).toBeInTheDocument()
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

    it('shows the same figures as text with no editing controls', async () => {
      renderMonth()
      const mine = await screen.findByRole('region', { name: 'Dina pengar' })
      expect(screen.queryAllByRole('textbox')).toHaveLength(0)
      expect(screen.queryAllByRole('button', { name: /^Ta bort / })).toHaveLength(0)
      expect(screen.queryByRole('button', { name: 'Lägg till utgift' })).toBeNull()
      expect(screen.queryByLabelText('Matbudget per månad')).toBeNull()
      expect(screen.queryByLabelText('Månadsinkomst efter skatt')).toBeNull()
      expect(
        within(screen.getByRole('region', { name: 'Matkonto' })).getByText(sek(8000)),
      ).toBeInTheDocument()
      expect(within(mine).getByText(sek(42000))).toBeInTheDocument()
      expect(within(mine).getByText(sek(12900))).toBeInTheDocument()
      expect(within(mine).getAllByRole('listitem')).toHaveLength(2)
      expect(within(mine).queryAllByRole('button')).toHaveLength(0)
    })

    it('has no "Deltagare…" menu item', async () => {
      renderMonth()
      await userEvent.click(await screen.findByRole('button', { name: 'Fler val för månaden' }))
      await screen.findByRole('menuitem', { name: 'Öppna igen' })
      expect(screen.queryByRole('menuitem', { name: 'Deltagare…' })).toBeNull()
    })
  })

  it('‹ from 2027-01 navigates to 2026-12', async () => {
    mockHouseholdData({ months: [jan2027, monthDec2026] })
    renderMonth('2027-01')
    expect(await screen.findByRole('heading', { name: 'januari 2027' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Föregående månad' }))
    expect(await screen.findByRole('heading', { name: 'december 2026' })).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Matkonto' })).toBeInTheDocument()
  })

  it('shows no expense rows for a month without entries', async () => {
    mockHouseholdData({ months: [{ ...monthDec2026, incomes: [], expenses: [] }] })
    renderMonth()
    const card = await screen.findByRole('region', { name: 'Dina pengar' })
    expect(within(card).getByLabelText('Månadsinkomst efter skatt')).toHaveValue('0')
    expect(within(card).queryAllByRole('listitem')).toHaveLength(0)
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
