import { getDefaultNormalizer, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLocation } from 'react-router-dom'
import { CurrentHouseholdContext } from '@/features/households/CurrentHouseholdContext'
import { formatMoney } from '@/shared/domain/money'
import {
  API_BASE_URL,
  detailOf,
  groceryItemMilk,
  groceryListSystemet,
  household,
  ids,
  monthDec2026,
  pantryMilk,
  pantryPeas,
  pantryYogurt,
  scheduleEvents,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { mockPantryData } from '@/test/msw/pantryHandlers'
import { mockScheduleData } from '@/test/msw/scheduleHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { BottomNav } from './BottomNav'

/** formatMoney uses non-breaking spaces; keep them when matching. */
const keepSpaces = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) }

const hid = household.id

function Probe() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

const shell = (
  <CurrentHouseholdContext.Provider value={household}>
    <Probe />
    <BottomNav householdId={hid} />
  </CurrentHouseholdContext.Provider>
)

const routes = [
  { path: '/hushall/:householdId/*', element: shell },
  { path: '/hushall/:householdId', element: shell },
]

function renderNav(route = `/hushall/${hid}/ekonomi/manad/2026-12`) {
  return renderWithProviders(null, { routes, route })
}

async function openSheet() {
  await userEvent.click(screen.getByRole('button', { name: 'Funktioner' }))
  return screen.findByRole('dialog', { name: 'Funktioner' })
}

const groceryItems = Array.from({ length: 8 }, (_, i) => ({
  ...groceryItemMilk,
  id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}`,
  name: `Vara ${i}`,
  isChecked: i < 3,
}))

describe('BottomNav', () => {
  beforeEach(() => {
    // Wednesday 2026-12-09, 10:30: the dentist (09:00–10:00) is over, lunch (12:00) is next.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T10:30:00'))
    mockHouseholdData({ months: [monthDec2026] })
    mockGroceryData([])
    mockScheduleData([scheduleEvents.dentist, scheduleEvents.lunch])
    mockPantryData([])
  })
  afterEach(() => vi.useRealTimers())

  it('links Hem and Inställningar', () => {
    renderNav()
    const nav = screen.getByRole('navigation', { name: 'Huvudmeny' })
    expect(within(nav).getByRole('link', { name: 'Hem' })).toHaveAttribute(
      'href',
      `/hushall/${hid}`,
    )
    expect(within(nav).getByRole('link', { name: 'Inställningar' })).toHaveAttribute(
      'href',
      `/hushall/${hid}/installningar`,
    )
  })

  it('marks the current section under the centre button', () => {
    renderNav()
    const nav = screen.getByRole('navigation', { name: 'Huvudmeny' })
    expect(within(nav).getByRole('button', { name: 'Funktioner' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(within(nav).getByText('Ekonomi')).toBeInTheDocument()
  })

  it('opens the features sheet with live and coming sections', async () => {
    renderNav()
    const sheet = await openSheet()
    const economy = within(sheet).getByRole('link', { name: /Ekonomi/ })
    expect(economy).toHaveAttribute('aria-current', 'page')
    expect(within(economy).getByText('Öppen nu')).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: /Inköpslista/ })).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: /Schema/ })).toHaveAttribute(
      'href',
      `/hushall/${hid}/schema`,
    )
    expect(within(sheet).getByRole('link', { name: /Skafferi/ })).toHaveAttribute(
      'href',
      `/hushall/${hid}/skafferi`,
    )
    expect(within(sheet).getByText('Matsedel')).toBeInTheDocument()
  })

  it('closes the sheet when a link is tapped, also the current one', async () => {
    renderNav()
    let sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('link', { name: /Ekonomi/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funktioner' })).toBeNull())

    sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('link', { name: /Inköpslista/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funktioner' })).toBeNull())
    expect(screen.getByTestId('location')).toHaveTextContent(`/hushall/${hid}/inkopslistor`)
  })

  describe('search', () => {
    it('sits between the title and the first group heading', async () => {
      renderNav()
      const sheet = await openSheet()
      const search = within(sheet).getByRole('searchbox', { name: 'Sök funktioner' })
      expect(search).toHaveAttribute('placeholder', 'Sök funktioner')
      const title = within(sheet).getByText('Funktioner', { selector: 'h2' })
      const heading = within(sheet).getByRole('heading', { name: 'Ditt hushåll' })
      expect(title.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(
        search.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it('filters live sections by label, case-insensitively', async () => {
      renderNav()
      const sheet = await openSheet()
      await userEvent.type(within(sheet).getByRole('searchbox'), 'SKAF')
      expect(within(sheet).getByRole('link', { name: /Skafferi/ })).toBeInTheDocument()
      expect(within(sheet).queryByRole('link', { name: /Ekonomi/ })).toBeNull()
      expect(within(sheet).queryByRole('link', { name: /Schema/ })).toBeNull()
      expect(within(sheet).queryByRole('heading', { name: 'Kommer snart' })).toBeNull()
    })

    it('also matches the static description', async () => {
      renderNav()
      const sheet = await openSheet()
      await userEvent.type(within(sheet).getByRole('searchbox'), 'handla')
      expect(within(sheet).getByRole('link', { name: /Inköpslista/ })).toBeInTheDocument()
      expect(within(sheet).queryByRole('link', { name: /Ekonomi/ })).toBeNull()
    })

    it('filters the coming-soon items and hides a group with no match', async () => {
      renderNav()
      const sheet = await openSheet()
      await userEvent.type(within(sheet).getByRole('searchbox'), 'matsed')
      expect(within(sheet).getByText('Matsedel')).toBeInTheDocument()
      expect(within(sheet).queryByText('Sysslor')).toBeNull()
      expect(within(sheet).getByRole('heading', { name: 'Kommer snart' })).toBeInTheDocument()
      expect(within(sheet).queryByRole('heading', { name: 'Ditt hushåll' })).toBeNull()
    })

    it('says when nothing matches', async () => {
      renderNav()
      const sheet = await openSheet()
      expect(within(sheet).queryByText('Inga funktioner matchar')).toBeNull()
      await userEvent.type(within(sheet).getByRole('searchbox'), 'qqq')
      expect(within(sheet).getByText('Inga funktioner matchar')).toBeInTheDocument()
      expect(within(sheet).queryByRole('heading', { name: 'Ditt hushåll' })).toBeNull()
      expect(within(sheet).queryByRole('heading', { name: 'Kommer snart' })).toBeNull()
    })

    it('starts empty each time the sheet is opened', async () => {
      renderNav()
      let sheet = await openSheet()
      await userEvent.type(within(sheet).getByRole('searchbox'), 'skaf')
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Funktioner' })).toBeNull())

      sheet = await openSheet()
      expect(within(sheet).getByRole('searchbox')).toHaveValue('')
      expect(within(sheet).getByRole('link', { name: /Ekonomi/ })).toBeInTheDocument()
    })
  })

  describe('live subtitles', () => {
    it('Ekonomi: who sends the caller money', async () => {
      renderNav()
      const sheet = await openSheet()
      const link = within(sheet).getByRole('link', { name: /Ekonomi/ })
      expect(
        await within(link).findByText(`Anna skickar dig ${formatMoney(1240, 'SEK')}`, keepSpaces),
      ).toBeInTheDocument()
    })

    it('Ekonomi: says the month is not created', async () => {
      mockHouseholdData({ months: [] })
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('December är inte skapad än')).toBeInTheDocument()
    })

    it('Ekonomi: the caller sends money', async () => {
      const month = {
        ...monthDec2026,
        settlement: {
          ...monthDec2026.settlement,
          transfers: [{ fromMemberId: ids.erik, toMemberId: ids.anna, amount: 500 }],
        },
      }
      mockHouseholdData({ months: [month] })
      renderNav()
      const sheet = await openSheet()
      expect(
        await within(sheet).findByText(
          `Du skickar ${formatMoney(500, 'SEK')} till Anna`,
          keepSpaces,
        ),
      ).toBeInTheDocument()
    })

    it('Schema: the next occurrence today', async () => {
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('Lunch med Lisa kl 12:00')).toBeInTheDocument()
    })

    it('Schema: says when nothing more is planned', async () => {
      mockScheduleData([scheduleEvents.dentist])
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('Inget mer idag')).toBeInTheDocument()
    })

    it('Inköpslista: items left and who shops', async () => {
      mockGroceryData([
        detailOf({ ...groceryListSystemet, shopperMemberId: ids.anna }, groceryItems),
      ])
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('5 kvar · Anna handlar')).toBeInTheDocument()
    })

    it('Inköpslista: Du handlar for the caller', async () => {
      mockGroceryData([
        detailOf({ ...groceryListSystemet, shopperMemberId: ids.erik }, groceryItems),
      ])
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('5 kvar · Du handlar')).toBeInTheDocument()
    })

    it('Inköpslista: no list yet', async () => {
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('Ingen lista än')).toBeInTheDocument()
    })

    it('Skafferi: the first needs-attention item', async () => {
      mockPantryData([pantryPeas, pantryMilk, pantryYogurt])
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('Yoghurt har gått ut')).toBeInTheDocument()
    })

    it('Skafferi: nothing needs doing', async () => {
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByText('Inget behöver åtgärdas')).toBeInTheDocument()
    })

    it('shows the static description while loading and when a query fails', async () => {
      server.use(
        http.get(`${API_BASE_URL}/api/households/${hid}/pantry-items`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      renderNav()
      const sheet = await openSheet()
      // Loading: Schema's data arrives later than the sheet.
      expect(within(sheet).getByRole('link', { name: /Skafferi/ })).toHaveTextContent(
        'Vad ni har hemma',
      )
      expect(await within(sheet).findByText('Lunch med Lisa kl 12:00')).toBeInTheDocument()
      await waitFor(() =>
        expect(within(sheet).getByRole('link', { name: /Skafferi/ })).toHaveTextContent(
          'Vad ni har hemma',
        ),
      )
      expect(within(sheet).queryByRole('img')).toBeNull()
    })
  })

  describe('Skafferi badge', () => {
    it('shows the number of items that need attention', async () => {
      mockPantryData([pantryPeas, pantryMilk, pantryYogurt])
      renderNav()
      const sheet = await openSheet()
      const link = within(sheet).getByRole('link', { name: /Skafferi/ })
      expect(await within(link).findByLabelText('3 varningar')).toHaveTextContent('3')
    })

    it('uses the singular for one item', async () => {
      mockPantryData([pantryPeas])
      renderNav()
      const sheet = await openSheet()
      expect(await within(sheet).findByLabelText('1 varning')).toBeInTheDocument()
    })

    it('is absent when nothing needs attention, and never on other sections', async () => {
      renderNav()
      const sheet = await openSheet()
      await within(sheet).findByText('Inget behöver åtgärdas')
      expect(within(sheet).queryByLabelText(/varning/)).toBeNull()
    })

    it('is only on Skafferi', async () => {
      mockPantryData([pantryPeas])
      renderNav()
      const sheet = await openSheet()
      await within(sheet).findByLabelText('1 varning')
      expect(
        within(within(sheet).getByRole('link', { name: /Ekonomi/ })).queryByRole('img'),
      ).toBeNull()
      expect(
        within(within(sheet).getByRole('link', { name: /Skafferi/ })).getByRole('img'),
      ).toBeInTheDocument()
    })
  })

  it('fetches the status only while the sheet is open', async () => {
    let pantryRequests = 0
    server.use(
      http.get(`${API_BASE_URL}/api/households/${hid}/pantry-items`, () => {
        pantryRequests += 1
        return HttpResponse.json({
          items: [],
          page: 1,
          pageSize: 100,
          totalCount: 0,
          totalPages: 1,
        })
      }),
    )
    renderNav()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(pantryRequests).toBe(0)
    const sheet = await openSheet()
    await within(sheet).findByText('Inget behöver åtgärdas')
    expect(pantryRequests).toBeGreaterThan(0)
  })
})
