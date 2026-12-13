import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useLocation, useParams } from 'react-router-dom'
import { createQueryClient } from '@/app/queryClient'
import { HouseholdLayout } from '@/features/households/HouseholdLayout'
import type { GroceryListDetailResponse, PantryItemResponse } from '@/shared/api/types'
import { createFakeHouseholdHub } from '@/test/fakeHouseholdHub'
import {
  API_BASE_URL,
  detailOf,
  groceryItemMilk,
  groceryListIca,
  groceryListIcaDetail,
  groceryListSystemet,
  ids,
  pantryPeas,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { mockPantryData } from '@/test/msw/pantryHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { GroceryListsHome } from './GroceryListsHome'
import { GroceryListsLayout } from './GroceryListsLayout'

const base = `${API_BASE_URL}/api/households/${ids.household}/grocery-lists`

function ListProbe() {
  return <p>{`list ${useParams().listId ?? ''}`}</p>
}

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <p data-testid="location">{`${pathname}${search}`}</p>
}

const routes = [
  {
    path: '/hushall/:householdId',
    element: <HouseholdLayout />,
    children: [
      {
        path: 'inkopslistor',
        element: (
          <>
            <GroceryListsLayout />
            <LocationProbe />
          </>
        ),
        children: [
          { index: true, element: <GroceryListsHome /> },
          { path: ':listId', element: <ListProbe /> },
        ],
      },
    ],
  },
]

let pantrySequence = 0
const lowStock = (name: string): PantryItemResponse => ({
  ...pantryPeas,
  id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(++pantrySequence).padStart(12, '0')}`,
  name,
})

const doneList = (
  id: string,
  name: string,
  completedAtUtc: string | null,
  createdAtUtc = '2026-11-01T08:00:00Z',
): GroceryListDetailResponse => ({
  ...detailOf(groceryListSystemet, [{ ...groceryItemMilk, isChecked: true, groceryListId: id }]),
  id,
  name,
  status: 'Done',
  completedAtUtc,
  createdAtUtc,
})

const older = doneList('dddddddd-0000-4000-8000-000000000001', 'Gammal', '2026-11-20T12:00:00Z')
const newest = doneList('dddddddd-0000-4000-8000-000000000002', 'Senast', '2026-12-05T12:00:00Z')

function renderSheet() {
  const queryClient = createQueryClient({ queryRetry: 0 })
  renderWithProviders(null, {
    routes,
    route: `/hushall/${ids.household}/inkopslistor?ny=1`,
    hub: () => createFakeHouseholdHub(),
    queryClient,
  })
}

/** Records the bodies of create and import requests, in order. */
function recordRequests() {
  const requests: { url: string; body: unknown }[] = []
  server.events.on('request:start', async ({ request }) => {
    if (request.method !== 'POST') return
    const text = await request.clone().text()
    requests.push({ url: new URL(request.url).pathname, body: text ? JSON.parse(text) : undefined })
  })
  return requests
}

const dialog = async () => within(await screen.findByRole('dialog', { name: 'Ny lista' }))
const createButton = (d: ReturnType<typeof within>) =>
  d.getByRole('button', { name: 'Skapa lista' })
const listsPath = `/hushall/${ids.household}/inkopslistor`

describe('NewGroceryListSheet', () => {
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData()
  })

  afterEach(() => {
    server.events.removeAllListeners()
  })

  it('offers a prefilled name and the three starts, Tom lista selected', async () => {
    mockGroceryData([groceryListIcaDetail])
    mockPantryData([lowStock('Ärtor')])
    renderSheet()
    const d = await dialog()
    expect(d.getByLabelText('Namn')).toHaveValue('Veckohandling')
    expect(d.getByRole('group', { name: 'Börja med' })).toBeInTheDocument()
    expect(d.getByRole('radio', { name: /Tom lista/ })).toBeChecked()
    expect(d.getByRole('radio', { name: /Skafferiförslag/ })).not.toBeChecked()
    expect(d.getByRole('radio', { name: /Kopiera senaste listan/ })).not.toBeChecked()
    expect(d.getByRole('button', { name: 'Avbryt' })).toBeInTheDocument()
  })

  it('Avbryt closes the sheet without creating a list', async () => {
    const store = mockGroceryData([])
    mockPantryData()
    renderSheet()
    const d = await dialog()
    await userEvent.click(d.getByRole('button', { name: 'Avbryt' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Ny lista' })).not.toBeInTheDocument(),
    )
    expect(screen.getByTestId('location')).toHaveTextContent(listsPath)
    expect(screen.getByTestId('location')).not.toHaveTextContent('ny=1')
    expect(store).toHaveLength(0)
  })

  it('validates the name', async () => {
    const store = mockGroceryData([])
    mockPantryData()
    renderSheet()
    const d = await dialog()
    await userEvent.clear(d.getByLabelText('Namn'))
    await userEvent.click(createButton(d))
    expect(await d.findByText('Ange ett namn')).toBeInTheDocument()
    await userEvent.type(d.getByLabelText('Namn'), 'x'.repeat(101))
    await userEvent.click(createButton(d))
    expect(await d.findByText('Högst 100 tecken')).toBeInTheDocument()
    expect(store).toHaveLength(0)
  })

  it('creates an empty list with only the name and opens it', async () => {
    const store = mockGroceryData([newest])
    mockPantryData([lowStock('Ärtor')])
    const requests = recordRequests()
    renderSheet()
    const d = await dialog()
    await userEvent.click(createButton(d))
    expect(await screen.findByText(/^list /)).toBeInTheDocument()
    expect(requests).toEqual([{ url: new URL(base).pathname, body: { name: 'Veckohandling' } }])
    expect(store.map((l) => l.name)).toEqual(['Senast', 'Veckohandling'])
    expect(screen.getByTestId('location')).toHaveTextContent(
      `${listsPath}/${store[1].id}`.replace(/$/, ''),
    )
    expect(screen.getByTestId('location')).not.toHaveTextContent('ny=1')
    expect(screen.queryByRole('dialog', { name: 'Ny lista' })).not.toBeInTheDocument()
  })

  describe('Kopiera senaste listan', () => {
    it('hints the most recently completed list and copies it', async () => {
      const store = mockGroceryData([older, newest, groceryListIcaDetail])
      mockPantryData()
      const requests = recordRequests()
      renderSheet()
      const d = await dialog()
      const copy = await d.findByRole('radio', { name: /Kopiera senaste listan/ })
      expect(copy).toBeEnabled()
      expect(copy).toHaveAccessibleName(/Senast/)
      await userEvent.click(copy)
      await userEvent.clear(d.getByLabelText('Namn'))
      await userEvent.type(d.getByLabelText('Namn'), 'Nästa')
      await userEvent.click(createButton(d))
      await waitFor(() => expect(screen.getByText(/^list /)).toBeInTheDocument())
      expect(requests).toEqual([
        { url: new URL(base).pathname, body: { name: 'Nästa', copyFromListId: newest.id } },
      ])
      const created = store.find((l) => l.name === 'Nästa')!
      expect(screen.getByText(`list ${created.id}`)).toBeInTheDocument()
      expect(created.items.map((i) => [i.name, i.isChecked])).toEqual([['Mjölk', false]])
    })

    it('falls back to the creation date of a list without a completion date', async () => {
      mockGroceryData([
        older,
        doneList(
          'dddddddd-0000-4000-8000-000000000003',
          'Utan datum',
          null,
          '2026-12-06T08:00:00Z',
        ),
      ])
      mockPantryData()
      renderSheet()
      const d = await dialog()
      expect(await d.findByRole('radio', { name: /Kopiera senaste listan/ })).toHaveAccessibleName(
        /Utan datum/,
      )
    })

    it('is disabled with a hint when there is no done list', async () => {
      mockGroceryData([groceryListIcaDetail])
      mockPantryData()
      renderSheet()
      const d = await dialog()
      await waitFor(() =>
        expect(d.getByRole('radio', { name: /Kopiera senaste listan/ })).toBeDisabled(),
      )
      expect(d.getByText('Inga klara listor än')).toBeInTheDocument()
    })
  })

  describe('Skafferiförslag', () => {
    it('hints the first three low-stock names and how many more', async () => {
      mockGroceryData([])
      mockPantryData(['Ärtor', 'Mjölk', 'Ris', 'Pasta', 'Salt'].map(lowStock))
      renderSheet()
      const d = await dialog()
      expect(await d.findByText('Ärtor, Mjölk, Ris +2 till')).toBeInTheDocument()
      expect(d.getByRole('radio', { name: /Skafferiförslag/ })).toBeEnabled()
    })

    it('lists all names when there are three or fewer', async () => {
      mockGroceryData([])
      mockPantryData(['Ärtor', 'Mjölk', 'Ris'].map(lowStock))
      renderSheet()
      const d = await dialog()
      expect(await d.findByText('Ärtor, Mjölk, Ris')).toBeInTheDocument()
    })

    it('is disabled with a hint when nothing is running low', async () => {
      mockGroceryData([])
      mockPantryData([{ ...lowStock('Ris'), isLowStock: false }])
      renderSheet()
      const d = await dialog()
      expect(await d.findByText('Inget håller på att ta slut')).toBeInTheDocument()
      expect(d.getByRole('radio', { name: /Skafferiförslag/ })).toBeDisabled()
    })

    it('creates the list, then imports the low-stock items, then opens it', async () => {
      const store = mockGroceryData([])
      mockPantryData([lowStock('Ärtor')])
      const requests = recordRequests()
      let importedInto: string | undefined
      server.use(
        http.post(`${base}/:listId/low-stock-imports`, ({ params }) => {
          importedInto = String(params.listId)
          return HttpResponse.json({ addedItems: [] })
        }),
      )
      renderSheet()
      const d = await dialog()
      await userEvent.click(await d.findByRole('radio', { name: /Skafferiförslag/ }))
      await userEvent.click(createButton(d))
      await waitFor(() => expect(screen.getByText(/^list /)).toBeInTheDocument())
      expect(store).toHaveLength(1)
      expect(importedInto).toBe(store[0].id)
      expect(requests).toEqual([
        { url: new URL(base).pathname, body: { name: 'Veckohandling' } },
        { url: `${new URL(base).pathname}/${store[0].id}/low-stock-imports`, body: undefined },
      ])
      expect(screen.getByText(`list ${store[0].id}`)).toBeInTheDocument()
    })

    it('still opens the new list and shows a toast when the import fails', async () => {
      const store = mockGroceryData([])
      mockPantryData([lowStock('Ärtor')])
      server.use(
        http.post(`${base}/:listId/low-stock-imports`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      renderSheet()
      const d = await dialog()
      await userEvent.click(await d.findByRole('radio', { name: /Skafferiförslag/ }))
      await userEvent.click(createButton(d))
      expect(
        await screen.findByText('Kunde inte lägga till varor från skafferiet.'),
      ).toBeInTheDocument()
      expect(await screen.findByText(`list ${store[0].id}`)).toBeInTheDocument()
    })
  })

  it('keeps the sheet open and shows the error when creating fails', async () => {
    mockGroceryData([])
    mockPantryData()
    server.use(http.post(base, () => HttpResponse.json({ status: 500 }, { status: 500 })))
    renderSheet()
    const d = await dialog()
    await userEvent.click(createButton(d))
    expect(await d.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Ny lista' })).toBeInTheDocument()
    expect(screen.queryByText(/^list /)).not.toBeInTheDocument()
    expect(createButton(d)).toBeEnabled()
  })

  it('disables Skapa lista while the request is in flight', async () => {
    mockGroceryData([])
    mockPantryData()
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    server.use(
      http.post(base, async () => {
        await gate
        await delay(0)
        return HttpResponse.json({ ...groceryListIca, id: ids.groceryListIca }, { status: 201 })
      }),
    )
    renderSheet()
    const d = await dialog()
    await userEvent.click(createButton(d))
    await waitFor(() => expect(createButton(d)).toBeDisabled())
    release()
    expect(await screen.findByText(`list ${ids.groceryListIca}`)).toBeInTheDocument()
  })

  it('does not fetch the pantry while the sheet is closed', async () => {
    mockGroceryData([])
    let fetched = 0
    mockPantryData()
    server.use(
      http.get(`${API_BASE_URL}/api/households/${ids.household}/pantry-items`, () => {
        fetched += 1
        return HttpResponse.json({
          items: [],
          page: 1,
          pageSize: 100,
          totalCount: 0,
          totalPages: 1,
        })
      }),
    )
    const queryClient = createQueryClient({ queryRetry: 0 })
    renderWithProviders(null, {
      routes,
      route: listsPath,
      hub: () => createFakeHouseholdHub(),
      queryClient,
    })
    await screen.findByRole('heading', { name: 'Inga inköpslistor än' })
    expect(fetched).toBe(0)
  })
})
