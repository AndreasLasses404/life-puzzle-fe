import { getDefaultNormalizer, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { setLastGroceryListId } from '@/features/grocery-lists/lastGroceryList'
import { newListSearch } from '@/features/grocery-lists/newListParam'
import type { GroceryListDetailResponse } from '@/shared/api/types'
import { formatMoney } from '@/shared/domain/money'
import { paths } from '@/shared/routes/paths'
import {
  API_BASE_URL,
  groceryItemMilk,
  groceryListIcaDetail,
  groceryListSystemet,
  household,
  ids,
  monthDec2026,
  monthDec2026Settled,
  pantryPasta,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockPantryData } from '@/test/msw/pantryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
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

const systemet: GroceryListDetailResponse = { ...groceryListSystemet, items: items(8, 3) }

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

  it('shows items left in the last used list', async () => {
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([groceryListIcaDetail, systemet])
    setLastGroceryListId(household.id, systemet.id)
    renderHome()
    const card = await screen.findByRole('link', { name: /Inköpslista/ })
    expect(await within(card).findByText('5 kvar')).toBeInTheDocument()
    expect(within(card).getByText('3 av 8 avbockade · Systemet')).toBeInTheDocument()
    expect(card).toHaveAttribute('href', paths.groceryList(household.id, systemet.id))
  })

  describe('shopper on the grocery card', () => {
    const renderWithShopper = async (shopperMemberId: string | null | undefined) => {
      mockHouseholdData({ months: [monthDec2026] })
      mockGroceryData([{ ...systemet, shopperMemberId }])
      setLastGroceryListId(household.id, systemet.id)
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
      const card = await screen.findByRole('link', { name: /Behöver åtgärd/ })
      expect(card).toHaveAttribute('href', paths.pantry(household.id))
      expect(within(card).getByText('5')).toBeInTheDocument()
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
      const card = await screen.findByRole('link', { name: /Behöver åtgärd/ })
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
      const card = await screen.findByRole('link', { name: /Behöver åtgärd/ })
      expect(within(card).getByText('12')).toBeInTheDocument()
    })

    it('is hidden when nothing needs attention', async () => {
      mockHouseholdData({ months: [monthDec2026] })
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
      await userEvent.click(await screen.findByRole('button', { name: 'Försök igen' }))
      expect(await screen.findByRole('link', { name: /Behöver åtgärd/ })).toBeInTheDocument()
    })
  })
})
