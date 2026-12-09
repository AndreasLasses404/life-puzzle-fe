import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { appRoutes } from '@/app/router'
import type { GroceryListDetailResponse } from '@/shared/api/types'
import { createFakeHouseholdHub, type FakeHouseholdHub } from '@/test/fakeHouseholdHub'
import {
  API_BASE_URL,
  groceryItemMilk,
  groceryListIca,
  groceryListIcaDetail,
  groceryListSystemet,
  ids,
} from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { groceryListKeys } from './api/groceryListKeys'

const listRoute = `/hushall/${ids.household}/inkopslistor/${ids.groceryListIca}`

function renderList(
  hub: FakeHouseholdHub = createFakeHouseholdHub(),
  ica: GroceryListDetailResponse = groceryListIcaDetail,
) {
  const store = mockGroceryData([{ ...groceryListSystemet, items: [] }, ica])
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

  it('shows how many are left under the heading', async () => {
    renderList()
    await screen.findByRole('heading', { level: 1, name: 'ICA' })
    expect(screen.getByText('1 kvar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mjölk' }))
    expect(screen.getByText('0 kvar')).toBeInTheDocument()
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

  it('a list that 404s is dropped from the lists so the section does not bounce back to it', async () => {
    mockGroceryData([{ ...groceryListSystemet, items: [] }])
    let icaRequests = 0
    server.use(
      http.get(
        `${API_BASE_URL}/api/households/${ids.household}/grocery-lists/${ids.groceryListIca}`,
        () => {
          icaRequests += 1
          return HttpResponse.json(
            { status: 404, errorCode: 'GroceryList.NotFound' },
            { status: 404 },
          )
        },
      ),
      http.get(`${API_BASE_URL}/api/households/${ids.household}/grocery-lists`, async () => {
        await delay(300)
        return HttpResponse.json(page([groceryListSystemet]))
      }),
    )
    const queryClient = createQueryClient({ queryRetry: 0 })
    // Stale lists still holding the deleted ICA (newest), e.g. a missed delete event.
    queryClient.setQueryData(groceryListKeys.lists(ids.household), [
      groceryListIca,
      groceryListSystemet,
    ])
    renderWithProviders(null, { routes: appRoutes, route: listRoute, queryClient })
    expect(await screen.findByRole('heading', { level: 1, name: 'Systemet' })).toBeInTheDocument()
    expect(icaRequests).toBe(1)
  })

  it('shows Återansluter… while reconnecting', async () => {
    const { hub } = renderList()
    await screen.findByRole('heading', { level: 1, name: 'ICA' })
    await waitFor(() => expect(hub.joined).toEqual([ids.household]))
    expect(screen.queryByText('Återansluter…')).not.toBeInTheDocument()
    act(() => hub.simulateReconnecting())
    expect(await screen.findByRole('status')).toHaveTextContent('Återansluter…')
  })

  describe('shopper', () => {
    const toggleButton = () => screen.findByRole('button', { name: 'Jag handlar' })

    it('toggles the caller as shopper on and off', async () => {
      const { store } = renderList()
      const button = await toggleButton()
      expect(button).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(button)
      expect(button).toHaveAttribute('aria-pressed', 'true')
      await waitFor(() =>
        expect(store.find((l) => l.id === ids.groceryListIca)?.shopperMemberId).toBe(ids.erik),
      )
      await userEvent.click(button)
      expect(button).toHaveAttribute('aria-pressed', 'false')
      await waitFor(() =>
        expect(store.find((l) => l.id === ids.groceryListIca)?.shopperMemberId).toBeNull(),
      )
    })

    it('shows another shopper and lets the caller take over', async () => {
      renderList(createFakeHouseholdHub(), { ...groceryListIcaDetail, shopperMemberId: ids.anna })
      expect(await screen.findByText('Anna handlar')).toBeInTheDocument()
      const button = await toggleButton()
      expect(button).toBeEnabled()
      expect(button).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(button)
      expect(button).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByText('Anna handlar')).not.toBeInTheDocument()
    })

    it('follows GroceryListUpdated events, including a clear', async () => {
      const { hub, live } = renderList()
      await toggleButton()
      await live()
      act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, shopperMemberId: ids.anna }))
      expect(await screen.findByText('Anna handlar')).toBeInTheDocument()
      act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, shopperMemberId: ids.erik }))
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Jag handlar' })).toHaveAttribute(
          'aria-pressed',
          'true',
        ),
      )
      expect(screen.queryByText('Anna handlar')).not.toBeInTheDocument()
      act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, shopperMemberId: null }))
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Jag handlar' })).toHaveAttribute(
          'aria-pressed',
          'false',
        ),
      )
      expect(screen.queryByText('Anna handlar')).not.toBeInTheDocument()
      expect(screen.queryByText('Erik handlar')).not.toBeInTheDocument()
    })
  })

  describe('editing', () => {
    const openMilk = async () => {
      await userEvent.click(await screen.findByRole('button', { name: /^Mjölk/ }))
      return screen.findByRole('dialog', { name: 'Ändra vara' })
    }
    const ica = (store: ReturnType<typeof renderList>['store']) =>
      store.find((l) => l.id === ids.groceryListIca)

    it('edits name and quantity', async () => {
      const { store } = renderList()
      const dialog = await openMilk()
      expect(within(dialog).getByLabelText('Vara')).toHaveValue('Mjölk')
      const quantity = within(dialog).getByLabelText('Mängd')
      await userEvent.clear(quantity)
      await userEvent.type(quantity, '3 l')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).not.toBeInTheDocument(),
      )
      expect(within(toBuy()).getByText('3 l')).toBeInTheDocument()
      await waitFor(() =>
        expect(ica(store)?.items[0]).toMatchObject({
          name: 'Mjölk',
          quantity: '3 l',
          isChecked: false,
        }),
      )
    })

    it('deletes from the sheet', async () => {
      const { store } = renderList()
      const dialog = await openMilk()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Ta bort vara' }))
      await waitFor(() =>
        expect(screen.queryByRole('checkbox', { name: 'Mjölk' })).not.toBeInTheDocument(),
      )
      await waitFor(() => expect(ica(store)?.items.map((i) => i.name)).toEqual(['Bröd']))
    })

    it('closes the item sheet when the item is deleted remotely', async () => {
      const { hub, live } = renderList()
      await live()
      await openMilk()
      act(() =>
        hub.emit('GroceryItemDeleted', {
          householdId: ids.household,
          groceryListId: ids.groceryListIca,
          groceryItemId: groceryItemMilk.id,
        }),
      )
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).not.toBeInTheDocument(),
      )
    })

    it('Rensa removes all ticked items', async () => {
      const { store } = renderList()
      await userEvent.click(await screen.findByRole('button', { name: 'Rensa' }))
      expect(screen.queryByRole('heading', { name: /Avbockat/ })).not.toBeInTheDocument()
      await waitFor(() => expect(ica(store)?.items.map((i) => i.name)).toEqual(['Mjölk']))
    })

    it('renames the list (heading and switcher update)', async () => {
      renderList()
      await userEvent.click(await screen.findByRole('button', { name: 'Fler val för listan' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Byt namn' }))
      const dialog = await screen.findByRole('dialog', { name: 'Byt namn' })
      const name = within(dialog).getByLabelText('Namn')
      expect(name).toHaveValue('ICA')
      await userEvent.clear(name)
      await userEvent.type(name, 'Willys')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'Willys' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Byt lista, nu Willys' }))
      expect(await screen.findByRole('menuitem', { name: 'Willys' })).toBeInTheDocument()
    })

    it('deletes the list after confirming and lands on the section', async () => {
      const { store } = renderList()
      await userEvent.click(await screen.findByRole('button', { name: 'Fler val för listan' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Ta bort lista' }))
      const confirm = await screen.findByRole('alertdialog', { name: 'Ta bort lista?' })
      expect(confirm).toHaveTextContent('Listan ICA och alla varor i den tas bort.')
      await userEvent.click(within(confirm).getByRole('button', { name: 'Ta bort' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'Systemet' })).toBeInTheDocument()
      expect(store.map((l) => l.name)).toEqual(['Systemet'])
      expect(screen.queryByText('Listan togs bort.')).not.toBeInTheDocument()
    })
  })
})
