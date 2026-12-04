import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { appRoutes } from '@/app/router'
import { createFakeGroceryHub, type FakeGroceryHub } from '@/test/fakeGroceryHub'
import {
  API_BASE_URL,
  groceryItemMilk,
  groceryListIcaDetail,
  groceryListSystemet,
  ids,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const listRoute = `/hushall/${ids.household}/inkopslistor/${ids.groceryListIca}`

function renderList(hub: FakeGroceryHub = createFakeGroceryHub()) {
  const store = mockGroceryData([{ ...groceryListSystemet, items: [] }, groceryListIcaDetail])
  const queryClient = createQueryClient({ queryRetry: 0 })
  renderWithProviders(null, { routes: appRoutes, route: listRoute, hub: () => hub, queryClient })
  /** Joined, and the catch-up refetch that follows joining has landed. */
  const live = () =>
    waitFor(() => {
      expect(hub.joined).toEqual([ids.household])
      expect(queryClient.isFetching()).toBe(0)
    })
  return { hub, store, live }
}

const toBuy = () => screen.getByRole('list', { name: 'Att köpa' })
const ticked = () => screen.getByRole('list', { name: 'Avbockat' })

describe('GroceryListPage', () => {
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData()
  })

  it('shows items to buy and an Avbockat group', async () => {
    renderList()
    expect(await screen.findByRole('heading', { level: 1, name: 'ICA' })).toBeInTheDocument()
    expect(within(toBuy()).getByRole('checkbox', { name: 'Mjölk' })).not.toBeChecked()
    expect(within(toBuy()).getByText('2 l')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Avbockat (1)' })).toBeInTheDocument()
    expect(within(ticked()).getByRole('checkbox', { name: 'Bröd' })).toBeChecked()
  })

  it('adds an item and keeps focus in Vara', async () => {
    const { store } = renderList()
    const name = await screen.findByLabelText('Vara')
    await userEvent.type(name, 'Ägg')
    await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
    expect(await within(toBuy()).findByRole('checkbox', { name: 'Ägg' })).toBeInTheDocument()
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveValue('')
    const ica = store.find((l) => l.id === ids.groceryListIca)
    expect(ica?.items.at(-1)).toMatchObject({ name: 'Ägg', quantity: null })
  })

  it('ticking moves the item to Avbockat immediately', async () => {
    renderList()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mjölk' }))
    expect(screen.getByRole('heading', { name: 'Avbockat (2)' })).toBeInTheDocument()
    expect(within(ticked()).getByRole('checkbox', { name: 'Mjölk' })).toBeChecked()
  })

  it('shows Listan är full on 409', async () => {
    renderList()
    server.use(
      http.post(`${API_BASE_URL}/api/households/${ids.household}/grocery-lists/:listId/items`, () =>
        HttpResponse.json({ status: 409, errorCode: 'GroceryList.Full' }, { status: 409 }),
      ),
    )
    await userEvent.type(await screen.findByLabelText('Vara'), 'Ägg')
    await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Listan är full (max 500 varor).')
  })

  it('remote item created appears', async () => {
    const { hub, live } = renderList()
    await screen.findByRole('checkbox', { name: 'Mjölk' })
    await live()
    act(() =>
      hub.emit('GroceryItemCreated', {
        ...groceryItemMilk,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8',
        name: 'Kaffe',
        quantity: null,
        createdAtUtc: '2026-12-04T09:00:00Z',
      }),
    )
    expect(await within(toBuy()).findByRole('checkbox', { name: 'Kaffe' })).toBeInTheDocument()
  })

  it('list deleted remotely while open: toast and back to the section', async () => {
    const { hub, store } = renderList()
    await screen.findByRole('heading', { level: 1, name: 'ICA' })
    await waitFor(() => expect(hub.joined).toEqual([ids.household]))
    store.splice(
      store.findIndex((l) => l.id === ids.groceryListIca),
      1,
    )
    act(() =>
      hub.emit('GroceryListDeleted', {
        householdId: ids.household,
        groceryListId: ids.groceryListIca,
      }),
    )
    expect(await screen.findByText('Listan togs bort.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Systemet' })).toBeInTheDocument()
  })

  it('shows Återansluter… while reconnecting', async () => {
    const { hub } = renderList()
    await screen.findByRole('heading', { level: 1, name: 'ICA' })
    await waitFor(() => expect(hub.joined).toEqual([ids.household]))
    expect(screen.queryByText('Återansluter…')).not.toBeInTheDocument()
    act(() => hub.simulateReconnecting())
    expect(await screen.findByRole('status')).toHaveTextContent('Återansluter…')
  })
})
