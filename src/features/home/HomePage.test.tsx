import { getDefaultNormalizer, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { newListSearch } from '@/features/grocery-lists/newListParam'
import type { ScheduleEventResponse } from '@/shared/api/types'
import { formatMoney } from '@/shared/domain/money'
import { paths } from '@/shared/routes/paths'
import {
  API_BASE_URL,
  groceryItemMilk,
  groceryListIcaDetail,
  detailOf,
  groceryListSystemet,
  household,
  ids,
  monthDec2026,
  monthDec2026Settled,
  pantryPasta,
  scheduleEvents,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockPantryData } from '@/test/msw/pantryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { mockScheduleData } from '@/test/msw/scheduleHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

/** formatMoney uses non-breaking spaces; keep them when matching. */
const keepSpaces = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) }

const items = (total: number, checked: number) =>
  Array.from({ length: total }, (_, i) => ({
    ...groceryItemMilk,
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`,
    name: `Vara ${i}`,
    isChecked: i < checked,
  }))

const systemet = detailOf(groceryListSystemet, items(8, 3))

function renderHome() {
  return renderWithProviders(null, { routes: appRoutes, route: paths.household(household.id) })
}

describe('HomePage', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-05T10:00:00'))
  })
  afterEach(() => vi.useRealTimers())

  it('greets the caller by name, with the household name as a muted line, and shows the date and members', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    renderHome()
    expect(await screen.findByRole('heading', { level: 1, name: 'Hej Erik' })).toBeInTheDocument()
    expect(screen.getByText('Hemma')).toBeInTheDocument()
    expect(screen.getByText('lördag 5 december')).toBeInTheDocument()
    expect(await screen.findByTitle('Erik')).toBeInTheDocument()
    expect(screen.getByTitle('Anna')).toBeInTheDocument()
  })

  it('summarises the current month', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    renderHome()
    const card = await screen.findByRole('link', { name: /Alla behåller i december/ })
    expect(card).toHaveAttribute('href', paths.economyMonth(household.id, '2026-12'))
    expect(within(card).getByText(formatMoney(27430, 'SEK'), keepSpaces)).toBeInTheDocument()
  })

  it('shows the month status on the summary card', async () => {
    mockHouseholdData({ months: [monthDec2026Settled] })
    mockGroceryData([])
    renderHome()
    const card = await screen.findByRole('link', { name: /Alla behåller i december/ })
    expect(within(card).getByText('Avräknad 5 december')).toBeInTheDocument()
  })

  it('names the transfer from the settlement when members fail to load', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}/members`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    renderHome()
    const card = await screen.findByRole('link', { name: /Alla behåller i december/ })
    expect(within(card).getByText('Anna skickar dig')).toBeInTheDocument()
  })

  it('falls back to the household name as the heading when members fail to load', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}/members`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    renderHome()
    expect(await screen.findByRole('heading', { level: 1, name: 'Hemma' })).toBeInTheDocument()
    await screen.findByRole('link', { name: /Alla behåller i december/ })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hemma')
    expect(screen.queryByText(/^Hej /)).toBeNull()
  })

  it('falls back to the household name when the caller is not among the members', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}`, () =>
        HttpResponse.json({ ...household, memberId: '99999999-9999-4999-8999-999999999999' }),
      ),
    )
    renderHome()
    await screen.findByTitle('Erik')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hemma')
    expect(screen.queryByText(/^Hej /)).toBeNull()
  })

  it('reads the amounts in the summary link to screen readers', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    renderHome()
    const card = await screen.findByRole('link', { name: /Alla behåller i december/ })
    expect(card).toHaveAccessibleName(expect.stringContaining(formatMoney(1240, 'SEK')))
  })

  it('says when the month is not created', async () => {
    mockHouseholdData({ months: [] })
    mockGroceryData([])
    renderHome()
    expect(await screen.findByRole('link', { name: /December är inte skapad än/ })).toHaveAttribute(
      'href',
      paths.economyMonth(household.id, '2026-12'),
    )
  })

  it('shows items left in the newest active list', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    const newer = { ...systemet, createdAtUtc: '2026-12-03T08:00:00Z' }
    mockGroceryData([groceryListIcaDetail, newer])
    renderHome()
    const card = await screen.findByRole('link', { name: /Inköpslista/ })
    expect(await within(card).findByText('5 kvar')).toBeInTheDocument()
    expect(within(card).getByText('3 av 8 avbockade · Systemet')).toBeInTheDocument()
    expect(card).toHaveAttribute('href', paths.groceryList(household.id, systemet.id))
  })

  it('skips done lists', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    const done = {
      ...systemet,
      createdAtUtc: '2026-12-03T08:00:00Z',
      status: 'Done' as const,
      completedAtUtc: '2026-12-04T12:00:00Z',
    }
    mockGroceryData([groceryListIcaDetail, done])
    renderHome()
    const card = await screen.findByRole('link', { name: /Inköpslista/ })
    expect(card).toHaveAttribute('href', paths.groceryList(household.id, groceryListIcaDetail.id))
  })

  describe('shopper on the grocery card', () => {
    const renderWithShopper = async (shopperMemberId: string | null | undefined) => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([{ ...systemet, shopperMemberId }])
      renderHome()
      const card = await screen.findByRole('link', { name: /Inköpslista/ })
      await within(card).findByText('5 kvar')
      return card
    }

    it('says Du handlar when the caller is shopping', async () => {
      const card = await renderWithShopper(ids.erik)
      expect(await within(card).findByText('Du handlar')).toBeInTheDocument()
    })

    it('names another member who is shopping', async () => {
      const card = await renderWithShopper(ids.anna)
      expect(await within(card).findByText('Anna handlar')).toBeInTheDocument()
    })

    it('shows nothing when nobody is shopping', async () => {
      const card = await renderWithShopper(null)
      expect(within(card).queryByText(/handlar/)).not.toBeInTheDocument()
    })
  })

  it('offers to create a list when there is none', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    renderHome()
    const card = await screen.findByRole('link', { name: /Ingen lista än/ })
    expect(card).toHaveAttribute('href', `${paths.groceryLists(household.id)}${newListSearch}`)
  })

  it('shows the food account', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    renderHome()
    const card = await screen.findByRole('link', { name: /Matkonto/ })
    expect(within(card).getByText(formatMoney(8000, 'SEK'), keepSpaces)).toBeInTheDocument()
    expect(
      within(card).getByText(`per månad · ${formatMoney(4000, 'SEK')} var`, keepSpaces),
    ).toBeInTheDocument()
  })

  describe('the income split card', () => {
    const split = /Vart din inkomst går/

    it("shows the caller's income and how it splits", async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      renderHome()
      const card = await screen.findByRole('region', { name: split })
      expect(within(card).getByRole('heading', { name: split })).toBeInTheDocument()
      expect(within(card).getByText(formatMoney(42000, 'SEK'), keepSpaces)).toBeInTheDocument()
      const rows = within(card)
        .getAllByRole('listitem')
        .map((r) => r.textContent?.replace(/\s/g, ' '))
      const row = (label: string, amount: number, percent: string) =>
        `${label}${formatMoney(amount, 'SEK')}${percent}`.replace(/\s/g, ' ')
      expect(rows).toEqual([
        row('Dina utgifter', 12900, '31 %'),
        row('Matkonto', 4000, '10 %'),
        row('Kvar före överföring', 25100, '60 %'),
      ])
      expect(within(card).getByRole('img')).toHaveAccessibleName(
        expect.stringContaining(formatMoney(25100, 'SEK')),
      )
      expect(card.closest('a')).toBeNull()
    })

    it('sits right after the month summary and before the schedule', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      renderHome()
      const card = await screen.findByRole('region', { name: split })
      expect(card.previousElementSibling).toBe(
        screen.getByRole('link', { name: /Alla behåller i december/ }),
      )
      expect(card.nextElementSibling).toBe(screen.getByRole('link', { name: /^Idag/ }))
    })

    it('is absent when the caller is not in the settlement', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      server.use(
        http.get(`${API_BASE_URL}/api/households/${household.id}`, () =>
          HttpResponse.json({ ...household, memberId: '99999999-9999-4999-8999-999999999999' }),
        ),
      )
      renderHome()
      await screen.findByRole('link', { name: /Alla behåller i december/ })
      expect(screen.queryByRole('region', { name: split })).toBeNull()
    })

    it('is absent when the month is missing', async () => {
      mockHouseholdData({ months: [] })
      mockGroceryData([])
      renderHome()
      await screen.findByRole('link', { name: /December är inte skapad än/ })
      expect(screen.queryByRole('region', { name: split })).toBeNull()
    })
  })

  describe('the Idag schedule card', () => {
    // The fake "today" is Saturday 2026-12-05.
    let eventSequence = 0
    const onSaturday = (
      title: string,
      memberId: string | null,
      start: string,
      end: string,
      extra: Partial<ScheduleEventResponse> = {},
    ): ScheduleEventResponse => ({
      ...scheduleEvents.dentist,
      id: `ffffffff-ffff-4fff-8fff-${String(++eventSequence).padStart(12, '0')}`,
      title,
      memberId,
      start: `2026-12-05T${start}`,
      end: `2026-12-05T${end}`,
      ...extra,
    })

    const renderCard = async (events: ScheduleEventResponse[] = []) => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      const { listRequests } = mockScheduleData(events)
      renderHome()
      return { card: await screen.findByRole('link', { name: /^Idag/ }), listRequests }
    }

    it('lists the occurrences of today with time or Heldag, title and member colour', async () => {
      const { card } = await renderCard([
        onSaturday('Tvätt', null, '00:00:00', '00:00:00', {
          isAllDay: true,
          end: '2026-12-06T00:00:00',
        }),
        onSaturday('Simning', ids.anna, '10:30:00', '11:30:00'),
        onSaturday('Bio', ids.erik, '19:00:00', '21:00:00'),
      ])
      expect(await within(card).findByText('Tvätt')).toBeInTheDocument()
      const rows = within(card).getAllByRole('listitem')
      expect(rows.map((r) => r.textContent)).toEqual([
        'HeldagTvätt',
        '10:30–11:30Simning',
        '19:00–21:00Bio',
      ])
      const dot = (row: HTMLElement) => row.querySelector('[aria-hidden]')
      expect(dot(rows[0])).toHaveClass('bg-member-household')
      expect(dot(rows[1])).toHaveClass('bg-member-2')
      expect(dot(rows[2])).toHaveClass('bg-member-1')
      expect(within(card).queryByText(/till$/)).not.toBeInTheDocument()
    })

    it('shows at most 3 and counts the rest', async () => {
      const { card } = await renderCard([
        onSaturday('A', null, '08:00:00', '09:00:00'),
        onSaturday('B', null, '09:00:00', '10:00:00'),
        onSaturday('C', null, '10:00:00', '11:00:00'),
        onSaturday('D', null, '11:00:00', '12:00:00'),
        onSaturday('EE', null, '12:00:00', '13:00:00'),
      ])
      expect(await within(card).findByText('A')).toBeInTheDocument()
      expect(within(card).getAllByRole('listitem')).toHaveLength(3)
      expect(within(card).getByText('+2 till')).toBeInTheDocument()
      expect(within(card).queryByText('D')).not.toBeInTheDocument()
    })

    it('shows no count for exactly 3', async () => {
      const { card } = await renderCard([
        onSaturday('A', null, '08:00:00', '09:00:00'),
        onSaturday('B', null, '09:00:00', '10:00:00'),
        onSaturday('C', null, '10:00:00', '11:00:00'),
      ])
      expect(await within(card).findByText('C')).toBeInTheDocument()
      expect(within(card).queryByText(/till$/)).not.toBeInTheDocument()
    })

    it('says Inget inplanerat when nothing is planned today', async () => {
      // Events on other days of the week do not count.
      const { card } = await renderCard([
        { ...scheduleEvents.dentist, start: '2026-12-04T09:00:00', end: '2026-12-04T10:00:00' },
      ])
      expect(await within(card).findByText('Inget inplanerat')).toBeInTheDocument()
    })

    it('links to the day view for today', async () => {
      const { card } = await renderCard()
      expect(card).toHaveAttribute(
        'href',
        `${paths.schedule(household.id)}?datum=2026-12-05&vy=dag`,
      )
    })

    it('asks for the week of today', async () => {
      const { listRequests } = await renderCard()
      await waitFor(() => expect(listRequests).toHaveLength(1))
      expect(listRequests[0].searchParams.get('from')).toBe('2026-11-30')
      expect(listRequests[0].searchParams.get('to')).toBe('2026-12-06')
    })

    it('shows a retry when the schedule fails, and keeps the other cards', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      server.use(
        http.get(`${API_BASE_URL}/api/households/${household.id}/schedule-events`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      renderHome()
      expect(await screen.findByRole('button', { name: 'Försök igen' })).toBeInTheDocument()
      expect(
        await screen.findByRole('link', { name: /Alla behåller i december/ }),
      ).toBeInTheDocument()
    })
  })

  it('keeps the other cards when one query fails', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}/grocery-lists`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    renderHome()
    expect(await screen.findByRole('button', { name: 'Försök igen' })).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: /Alla behåller i december/ }),
    ).toBeInTheDocument()
  })

  describe('Skafferi tile', () => {
    const tracked = (name: string, overrides = {}) => ({
      ...pantryPasta,
      id: `dddddddd-dddd-4ddd-8ddd-${name.padEnd(12, '0').slice(0, 12)}`,
      name,
      isExpiringSoon: false,
      isLowStock: false,
      ...overrides,
    })

    it('shows the alert count and tracked items, and links to the pantry', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      mockPantryData([
        tracked('Mjölk', { isExpiringSoon: true, daysUntilExpiry: 1 }),
        tracked('Ärtor', { isLowStock: true }),
        tracked('Ris'),
        tracked('Mjöl'),
      ])
      renderHome()
      const card = await screen.findByRole('link', { name: /Skafferi/ })
      expect(card).toHaveAttribute('href', paths.pantry(household.id))
      expect(within(card).getByText('2 varningar')).toBeInTheDocument()
      expect(within(card).getByText('4 varor')).toBeInTheDocument()
    })

    it('says 1 varning in the singular', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      mockPantryData([tracked('Ärtor', { isLowStock: true }), tracked('Ris')])
      renderHome()
      const card = await screen.findByRole('link', { name: /Skafferi/ })
      expect(within(card).getByText('1 varning')).toBeInTheDocument()
      expect(within(card).getByText('2 varor')).toBeInTheDocument()
    })

    it('renders for an empty pantry and when the month is not created', async () => {
      mockHouseholdData({ months: [] })
      mockGroceryData([])
      mockPantryData([])
      renderHome()
      const card = await screen.findByRole('link', { name: /Skafferi/ })
      expect(within(card).getByText('0 varningar')).toBeInTheDocument()
      expect(within(card).getByText('0 varor')).toBeInTheDocument()
    })

    it('shows an error with a working retry', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      server.use(
        http.get(`${API_BASE_URL}/api/households/${household.id}/pantry-items`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      renderHome()
      const title = (await screen.findAllByText('Skafferi'))[0]
      expect(title.closest('a')).toBeNull()
      mockPantryData([tracked('Ärtor', { isLowStock: true }), tracked('Ris')])
      await userEvent.click((await screen.findAllByRole('button', { name: 'Försök igen' }))[0])
      const card = await screen.findByRole('link', { name: /Skafferi/ })
      expect(within(card).getByText('1 varning')).toBeInTheDocument()
      expect(within(card).getByText('2 varor')).toBeInTheDocument()
    })
  })

  describe('Hushållets inkomst tile', () => {
    it('shows the total income, earners and expenses, and links to the month', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      mockPantryData([])
      renderHome()
      const card = await screen.findByRole('link', { name: /Hushållets inkomst/ })
      expect(card).toHaveAttribute('href', paths.economyMonth(household.id, '2026-12'))
      expect(within(card).getByText(formatMoney(77000, 'SEK'), keepSpaces)).toBeInTheDocument()
      expect(
        within(card).getByText(
          `2 inkomsttagare · ${formatMoney(14140, 'SEK')} utgifter`,
          keepSpaces,
        ),
      ).toBeInTheDocument()
    })

    it('does not count a member without income as an earner', async () => {
      const [erik, anna] = monthDec2026.settlement.members
      mockHouseholdData({
        months: [
          {
            ...monthDec2026,
            settlement: {
              ...monthDec2026.settlement,
              members: [erik, { ...anna, totalIncome: 0 }],
            },
          },
        ],
      })
      mockGroceryData([])
      mockPantryData([])
      renderHome()
      const card = await screen.findByRole('link', { name: /Hushållets inkomst/ })
      expect(within(card).getByText(formatMoney(42000, 'SEK'), keepSpaces)).toBeInTheDocument()
      expect(
        within(card).getByText(
          `1 inkomsttagare · ${formatMoney(14140, 'SEK')} utgifter`,
          keepSpaces,
        ),
      ).toBeInTheDocument()
    })

    it('is absent when the month is not created', async () => {
      mockHouseholdData({ months: [] })
      mockGroceryData([])
      mockPantryData([])
      renderHome()
      await screen.findByRole('link', { name: /December är inte skapad än/ })
      await screen.findByRole('link', { name: /Skafferi/ })
      expect(screen.queryByText('Hushållets inkomst')).toBeNull()
    })
  })

  describe('Behöver åtgärd', () => {
    const attention = (name: string, overrides = {}) => ({
      ...pantryPasta,
      id: `cccccccc-cccc-4ccc-8ccc-${name.padEnd(12, '0').slice(0, 12)}`,
      name,
      ...overrides,
    })
    const soon = (name: string, daysUntilExpiry: number) =>
      attention(name, { isExpiringSoon: true, daysUntilExpiry })
    const low = (name: string) => attention(name, { isLowStock: true })

    it('shows the count and up to three rows: expiring first, then low stock', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      mockPantryData([
        low('Ärtor'),
        soon('Grädde', 2),
        low('Pasta'),
        soon('Yoghurt', -1),
        soon('Mjölk', 0),
      ])
      renderHome()
      const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
      expect(within(card).getByRole('link', { name: /Yoghurt/ })).toHaveAttribute(
        'href',
        paths.pantry(household.id),
      )
      // 5 pantry items plus the food account to-do
      expect(await within(card).findByText('6')).toBeInTheDocument()
      const rows = within(card).getAllByRole('listitem')
      expect(rows.map((r) => r.textContent)).toEqual([
        'YoghurtUtgånget',
        'MjölkSnart utgånget',
        'GräddeSnart utgånget',
      ])
    })

    it('shows the low-stock badge on rows that are only running low', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      mockPantryData([low('Ärtor')])
      renderHome()
      const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
      expect(within(card).getByText('Ärtor')).toBeInTheDocument()
      expect(within(card).getByText('Lite kvar')).toBeInTheDocument()
    })

    it('uses the total count of the server, not the rows it got', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      server.use(
        http.get(`${API_BASE_URL}/api/households/${household.id}/pantry-items`, ({ request }) => {
          expect(new URL(request.url).searchParams.get('needsAttention')).toBe('true')
          return HttpResponse.json({
            items: [soon('Mjölk', 1)],
            page: 1,
            pageSize: 100,
            totalCount: 12,
            totalPages: 1,
          })
        }),
      )
      renderHome()
      const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
      expect(await within(card).findByText('13')).toBeInTheDocument()
    })

    it('is hidden when nothing needs attention and there is no to-do', async () => {
      mockHouseholdData({ months: [monthDec2026Settled] })
      mockGroceryData([])
      mockPantryData([attention('Pasta')])
      const answered = new Promise<void>((resolve) =>
        server.events.on('response:mocked', ({ request }) => {
          if (request.url.includes('needsAttention=true')) resolve()
        }),
      )
      renderHome()
      await screen.findByRole('link', { name: /Matkonto/ })
      await answered
      await waitFor(() => expect(document.querySelector('[data-slot="skeleton"]')).toBeNull())
      expect(screen.queryByText('Behöver åtgärd')).toBeNull()
    })

    it('shows an error with retry like the other cards', async () => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([])
      server.use(
        http.get(`${API_BASE_URL}/api/households/${household.id}/pantry-items`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      renderHome()
      expect(await screen.findByText('Behöver åtgärd')).toBeInTheDocument()
      mockPantryData([soon('Mjölk', 1)])
      // The Skafferi tile fails too; its retry refetches the same queries.
      await userEvent.click((await screen.findAllByRole('button', { name: 'Försök igen' }))[0])
      expect(await screen.findByRole('region', { name: 'Behöver åtgärd' })).toBeInTheDocument()
      expect(await screen.findByRole('link', { name: /Mjölk/ })).toBeInTheDocument()
    })

    describe('food account to-do', () => {
      const todoName = `Skicka ${formatMoney(4000, 'SEK')} till matkontot`
      const todoText = (card: HTMLElement) =>
        within(card).queryByRole('link', { name: /till matkontot/ })

      const withMonth = (month: typeof monthDec2026 | typeof monthDec2026Settled) => {
        mockHouseholdData({ months: [month] })
        mockGroceryData([])
      }

      it('is shown below the pantry rows and links to the month', async () => {
        withMonth(monthDec2026)
        mockPantryData([soon('Mjölk', 1)])
        renderHome()
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        const todo = await within(card).findByRole('link', { name: /till matkontot/ })
        expect(todo).toHaveAttribute('href', paths.economyMonth(household.id, '2026-12'))
        expect(within(todo).getByText(todoName, keepSpaces)).toBeInTheDocument()
        expect(within(todo).getByText('Att göra')).toBeInTheDocument()
        const links = within(card).getAllByRole('link')
        expect(links.at(-1)).toBe(todo)
        expect(links[0]).toHaveAttribute('href', paths.pantry(household.id))
        // The to-do is no list row and does not count toward the 3 pantry rows.
        expect(within(card).getAllByRole('listitem')).toHaveLength(1)
        expect(await within(card).findByText('2')).toBeInTheDocument()
      })

      it('does not nest links', async () => {
        withMonth(monthDec2026)
        mockPantryData([soon('Mjölk', 1)])
        renderHome()
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        await within(card).findByRole('link', { name: /till matkontot/ })
        for (const link of within(card).getAllByRole('link')) {
          expect(link.querySelector('a')).toBeNull()
        }
      })

      it('is the only content of the card when the pantry is empty', async () => {
        withMonth(monthDec2026)
        mockPantryData([])
        renderHome()
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        const todo = await within(card).findByRole('link', { name: /till matkontot/ })
        expect(todo).toHaveAttribute('href', paths.economyMonth(household.id, '2026-12'))
        await waitFor(() => expect(document.querySelector('[data-slot="skeleton"]')).toBeNull())
        expect(within(card).queryAllByRole('listitem')).toHaveLength(0)
        expect(within(card).getAllByRole('link')).toHaveLength(1)
        expect(await within(card).findByText('1')).toBeInTheDocument()
      })

      it('is still shown when the pantry query fails', async () => {
        withMonth(monthDec2026)
        server.use(
          http.get(`${API_BASE_URL}/api/households/${household.id}/pantry-items`, () =>
            HttpResponse.json({ status: 500 }, { status: 500 }),
          ),
        )
        renderHome()
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        expect(
          await within(card).findByRole('link', { name: /till matkontot/ }),
        ).toBeInTheDocument()
        expect(await within(card).findByRole('button', { name: 'Försök igen' })).toBeInTheDocument()
      })

      it('is hidden for a settled month', async () => {
        withMonth(monthDec2026Settled)
        mockPantryData([soon('Mjölk', 1)])
        renderHome()
        await screen.findByRole('link', { name: /Matkonto/ })
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        expect(todoText(card)).toBeNull()
        expect(await within(card).findByText('1')).toBeInTheDocument()
      })

      it('is hidden when the food account transfer is 0', async () => {
        const members = monthDec2026.settlement.members.map((m) => ({
          ...m,
          foodAccountTransfer: 0,
        }))
        withMonth({
          ...monthDec2026,
          settlement: { ...monthDec2026.settlement, members },
        })
        mockPantryData([soon('Mjölk', 1)])
        renderHome()
        await screen.findByRole('link', { name: /Matkonto/ })
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        expect(todoText(card)).toBeNull()
        expect(await within(card).findByText('1')).toBeInTheDocument()
      })

      it('is hidden when the month is not created', async () => {
        mockHouseholdData({ months: [] })
        mockGroceryData([])
        mockPantryData([soon('Mjölk', 1)])
        renderHome()
        await screen.findByRole('link', { name: /December är inte skapad än/ })
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        await within(card).findByRole('link', { name: /Mjölk/ })
        expect(todoText(card)).toBeNull()
      })

      it('is hidden when the caller has no settlement row', async () => {
        withMonth(monthDec2026)
        server.use(
          http.get(`${API_BASE_URL}/api/households/${household.id}`, () =>
            HttpResponse.json({ ...household, memberId: '99999999-9999-4999-8999-999999999999' }),
          ),
        )
        mockPantryData([soon('Mjölk', 1)])
        renderHome()
        await screen.findByRole('link', { name: /Matkonto/ })
        const card = await screen.findByRole('region', { name: 'Behöver åtgärd' })
        await within(card).findByRole('link', { name: /Mjölk/ })
        expect(todoText(card)).toBeNull()
      })
    })
  })
})
