import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { useParams } from 'react-router-dom'
import { createQueryClient } from '@/app/queryClient'
import { HouseholdLayout } from '@/features/households/HouseholdLayout'
import type { GroceryListDetailResponse } from '@/shared/api/types'
import { createFakeHouseholdHub } from '@/test/fakeHouseholdHub'
import {
  API_BASE_URL,
  groceryItemMilk,
  groceryListIca,
  groceryListIcaDetail,
  detailOf,
  groceryListSystemet,
  ids,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { mockPantryData } from '@/test/msw/pantryHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { GroceryListsHome } from './GroceryListsHome'
import { GroceryListsLayout } from './GroceryListsLayout'

function ListProbe() {
  return <p>{`list ${useParams().listId ?? ''}`}</p>
}

const routes = [
  {
    path: '/hushall/:householdId',
    element: <HouseholdLayout />,
    children: [
      {
        path: 'inkopslistor',
        element: <GroceryListsLayout />,
        children: [
          { index: true, element: <GroceryListsHome /> },
          { path: ':listId', element: <ListProbe /> },
        ],
      },
    ],
  },
]

const systemetDetail = detailOf(groceryListSystemet, [])

const done = (
  id: string,
  name: string,
  completedAtUtc: string,
  overrides: Partial<GroceryListDetailResponse> = {},
): GroceryListDetailResponse => ({
  ...detailOf(groceryListSystemet, []),
  id,
  name,
  status: 'Done',
  completedAtUtc,
  completedByMemberId: ids.anna,
  ...overrides,
})

function render(hub = createFakeHouseholdHub(), route = `/hushall/${ids.household}/inkopslistor`) {
  const queryClient = createQueryClient({ queryRetry: 0 })
  renderWithProviders(null, { routes, route, hub: () => hub, queryClient })
  return { hub, queryClient }
}

describe('GroceryListsHome', () => {
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData()
    mockPantryData()
  })

  it('stays on the overview and never redirects to a list', async () => {
    mockGroceryData([groceryListIcaDetail, systemetDetail])
    render()
    expect(await screen.findByRole('heading', { level: 1, name: 'Inköpslistor' })).toBeVisible()
    expect(screen.queryByText(/^list /)).not.toBeInTheDocument()
  })

  it('shows the active lists newest first with progress and who is shopping', async () => {
    mockGroceryData([
      groceryListIcaDetail,
      { ...systemetDetail, shopperMemberId: ids.anna },
      done('dddddddd-0000-4000-8000-000000000001', 'Gammal', '2026-12-04T12:00:00Z'),
    ])
    render()
    expect(await screen.findByText('2 aktiva listor · delas med alla')).toBeInTheDocument()
    const heading = screen.getByRole('heading', { name: 'Aktiva' })
    const section = heading.closest('section') as HTMLElement
    const links = within(section).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      `/hushall/${ids.household}/inkopslistor/${ids.groceryListIca}`,
      `/hushall/${ids.household}/inkopslistor/${ids.groceryListSystemet}`,
    ])
    const [ica, systemet] = links
    expect(within(ica).getByText('ICA')).toBeInTheDocument()
    expect(within(ica).getByText('ons 2 dec')).toBeInTheDocument()
    expect(within(ica).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0.5')
    expect(within(ica).getByText('1 av 2 köpta · Inte påbörjad')).toBeInTheDocument()
    expect(within(systemet).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    expect(within(systemet).getByText('0 av 0 köpta · Anna handlar')).toBeInTheDocument()
  })

  it('shows done lists grouped by month of completion, newest first', async () => {
    mockGroceryData([
      done('dddddddd-0000-4000-8000-000000000001', 'Novemberlistan', '2026-11-20T12:00:00Z', {
        items: [groceryItemMilk, groceryItemMilk],
      }),
      done('dddddddd-0000-4000-8000-000000000002', 'Tidig dec', '2026-12-02T12:00:00Z'),
      done('dddddddd-0000-4000-8000-000000000003', 'Sen dec', '2026-12-05T12:00:00Z'),
    ])
    render()
    const heading = await screen.findByRole('heading', { name: 'Tidigare listor' })
    expect(screen.queryByRole('heading', { name: 'Aktiva' })).not.toBeInTheDocument()
    expect(screen.getByText('0 aktiva listor · delas med alla')).toBeInTheDocument()
    const section = heading.closest('section') as HTMLElement
    expect(
      within(section)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['December 2026', 'November 2026'])
    const links = within(section).getAllByRole('link')
    expect(links.map((l) => within(l).getByText(/^(Sen|Tidig|November)/).textContent)).toEqual([
      'Sen dec',
      'Tidig dec',
      'Novemberlistan',
    ])
    expect(within(links[0]).getByText('lör 5 dec')).toBeInTheDocument()
    expect(within(links[0]).getByText('0 varor · Klar av Anna')).toBeInTheDocument()
    expect(links[2]).toHaveAttribute(
      'href',
      `/hushall/${ids.household}/inkopslistor/dddddddd-0000-4000-8000-000000000001`,
    )
  })

  it('opens a list from the overview', async () => {
    mockGroceryData([groceryListIcaDetail])
    render()
    await userEvent.click(await screen.findByRole('link', { name: /ICA/ }))
    expect(await screen.findByText(`list ${groceryListIca.id}`)).toBeInTheDocument()
  })

  it('shows the empty state and creates a list', async () => {
    const store = mockGroceryData([])
    render()
    expect(await screen.findByRole('heading', { name: 'Inga inköpslistor än' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Aktiva' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Tidigare listor' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Skapa lista' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ny lista' })
    const name = within(dialog).getByLabelText('Namn')
    expect(name).toHaveValue('Veckohandling')
    await userEvent.clear(name)
    await userEvent.type(name, 'ICA')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Skapa lista' }))
    expect(await screen.findByText(`list ${store[0].id}`)).toBeInTheDocument()
    expect(store.map((l) => l.name)).toEqual(['ICA'])
    expect(screen.queryByRole('dialog', { name: 'Ny lista' })).not.toBeInTheDocument()
  })

  it('"Ny inköpslista" opens the new-list sheet', async () => {
    mockGroceryData([groceryListIcaDetail])
    render()
    await userEvent.click(await screen.findByRole('link', { name: 'Ny inköpslista' }))
    expect(await screen.findByRole('dialog', { name: 'Ny lista' })).toBeInTheDocument()
  })

  it('shows Laddar… and then an error with a retry', async () => {
    server.use(
      http.get(`${API_BASE_URL}/api/households/${ids.household}/grocery-lists`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    render()
    expect(screen.getByText('Laddar…')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /försök igen/i })).toBeInTheDocument()
  })

  describe('realtime', () => {
    it('moves a list that became done to Tidigare listor', async () => {
      mockGroceryData([groceryListIcaDetail, systemetDetail])
      const { hub } = render()
      await screen.findByRole('heading', { name: 'Aktiva' })
      await waitFor(() => expect(hub.joined).toEqual([ids.household]))
      act(() =>
        hub.emit('GroceryListUpdated', {
          ...groceryListIca,
          status: 'Done',
          completedAtUtc: '2026-12-05T12:00:00Z',
          completedByMemberId: ids.anna,
        }),
      )
      const previous = (await screen.findByRole('heading', { name: 'Tidigare listor' })).closest(
        'section',
      ) as HTMLElement
      expect(within(previous).getByRole('link', { name: /ICA/ })).toBeInTheDocument()
      const active = screen.getByRole('heading', { name: 'Aktiva' }).closest('section')!
      expect(within(active).queryByRole('link', { name: /ICA/ })).not.toBeInTheDocument()
      expect(screen.getByText('1 aktiva listor · delas med alla')).toBeInTheDocument()
    })

    it('refreshes the counts when an item changes', async () => {
      const store = mockGroceryData([groceryListIcaDetail])
      const { hub } = render()
      expect(await screen.findByText('1 av 2 köpta · Inte påbörjad')).toBeInTheDocument()
      await waitFor(() => expect(hub.joined).toEqual([ids.household]))
      store[0].items[0].isChecked = true
      act(() => hub.emit('GroceryItemUpdated', { ...groceryItemMilk, isChecked: true }))
      expect(await screen.findByText('2 av 2 köpta · Inte påbörjad')).toBeInTheDocument()
    })
  })
})
