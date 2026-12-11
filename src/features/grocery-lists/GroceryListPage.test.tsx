import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { appRoutes } from '@/app/router'
import type { GroceryItemResponse, GroceryListDetailResponse } from '@/shared/api/types'
import { createFakeHouseholdHub, type FakeHouseholdHub } from '@/test/fakeHouseholdHub'
import {
  API_BASE_URL,
  groceryItemBread,
  groceryItemMilk,
  groceryListIca,
  groceryListIcaDetail,
  detailOf,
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
  const store = mockGroceryData([detailOf(groceryListSystemet, []), ica])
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
    expect(screen.getByText(/· 1 kvar ·/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mjölk' }))
    expect(screen.getByText(/· 0 kvar ·/)).toBeInTheDocument()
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
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Inköpslistor' }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Systemet/ })).toBeInTheDocument()
  })

  it('a list that 404s is dropped from the lists so the section does not bounce back to it', async () => {
    mockGroceryData([detailOf(groceryListSystemet, [])])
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
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Inköpslistor' }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Systemet/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /ICA/ })).not.toBeInTheDocument()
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
      expect(await screen.findByText(/Anna handlar/)).toBeInTheDocument()
      const button = await toggleButton()
      expect(button).toBeEnabled()
      expect(button).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(button)
      expect(button).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByText(/Anna handlar/)).not.toBeInTheDocument()
    })

    it('follows GroceryListUpdated events, including a clear', async () => {
      const { hub, live } = renderList()
      await toggleButton()
      await live()
      act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, shopperMemberId: ids.anna }))
      expect(await screen.findByText(/Anna handlar/)).toBeInTheDocument()
      act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, shopperMemberId: ids.erik }))
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Jag handlar' })).toHaveAttribute(
          'aria-pressed',
          'true',
        ),
      )
      expect(screen.queryByText(/Anna handlar/)).not.toBeInTheDocument()
      act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, shopperMemberId: null }))
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Jag handlar' })).toHaveAttribute(
          'aria-pressed',
          'false',
        ),
      )
      expect(screen.queryByText(/Anna handlar/)).not.toBeInTheDocument()
      expect(screen.queryByText(/Erik handlar/)).not.toBeInTheDocument()
      expect(screen.getByText(/Inte påbörjad/)).toBeInTheDocument()
    })
  })

  describe('categories', () => {
    const pantryItemId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'
    const withItems = (items: GroceryListDetailResponse['items']): GroceryListDetailResponse => ({
      ...groceryListIcaDetail,
      items,
    })
    const mjolk = (category: string | null) => ({ ...groceryItemMilk, category })
    const ica = (store: ReturnType<typeof renderList>['store']) =>
      store.find((l) => l.id === ids.groceryListIca)
    const openMilk = async () => {
      await userEvent.click(await screen.findByRole('button', { name: /^Mjölk/ }))
      return screen.findByRole('dialog', { name: 'Ändra vara' })
    }
    const pick = async (dialog: HTMLElement, option: string) => {
      await userEvent.click(within(dialog).getByRole('combobox', { name: 'Kategori' }))
      await userEvent.click(await screen.findByRole('option', { name: option }))
    }
    const save = async (dialog: HTMLElement) => {
      await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).not.toBeInTheDocument(),
      )
    }

    it('groups unchecked items by category in store order, uncategorised last', async () => {
      const item = (id: string, name: string, category: string | null) => ({
        ...groceryItemMilk,
        id,
        name,
        category,
        quantity: null,
        createdAtUtc: `2026-12-02T09:0${id.slice(-1)}:00Z`,
      })
      renderList(
        createFakeHouseholdHub(),
        withItems([
          item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'Tvättmedel', null),
          item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 'Pasta', 'DryGoods'),
          item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', 'Gurka', 'Produce'),
          item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', 'Ketchup', 'Sauces'),
          item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7', 'Tomat', 'produce'),
          groceryItemBread,
        ]),
      )
      await screen.findByRole('heading', { level: 1, name: 'ICA' })
      const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
      expect(headings).toEqual(['Frukt & grönt', 'Skafferi', 'Utan kategori', 'Avbockat (1)'])
      const names = (list: string) =>
        within(screen.getByRole('list', { name: list }))
          .getAllByRole('checkbox')
          .map((c) => c.getAttribute('aria-label') ?? c.closest('li')?.textContent)
      expect(names('Frukt & grönt')).toEqual(['Gurka', 'Tomat'])
      expect(names('Skafferi')).toEqual(['Pasta'])
      expect(names('Utan kategori')).toEqual(['Tvättmedel', 'Ketchup'])
      expect(screen.queryByRole('list', { name: 'Att köpa' })).not.toBeInTheDocument()
      // Ticked items stay flat at the bottom and the count is unchanged.
      expect(within(ticked()).getByRole('checkbox', { name: 'Bröd' })).toBeChecked()
      expect(screen.getByText(/· 5 kvar ·/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Rensa' })).toBeInTheDocument()
    })

    it('shows the flat list without headings when no unchecked item has a known category', async () => {
      renderList(createFakeHouseholdHub(), withItems([mjolk('Sauces'), groceryItemBread]))
      expect(
        await within(await screen.findByRole('list', { name: 'Att köpa' })).findByRole('checkbox', {
          name: 'Mjölk',
        }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Utan kategori' })).not.toBeInTheDocument()
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
        'Avbockat (1)',
      ])
    })

    it('keeps the category and pantry link when an item is checked and unchecked', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withItems([{ ...mjolk('Dairy'), pantryItemId, pantryQuantity: 2.5 }]),
      )
      const checkbox = await screen.findByRole('checkbox', { name: 'Mjölk' })
      await userEvent.click(checkbox)
      await waitFor(() => expect(ica(store)?.items[0].isChecked).toBe(true))
      expect(ica(store)?.items[0]).toMatchObject({
        category: 'Dairy',
        pantryItemId,
        pantryQuantity: 2.5,
      })
      await userEvent.click(await screen.findByRole('checkbox', { name: 'Mjölk' }))
      await waitFor(() => expect(ica(store)?.items[0].isChecked).toBe(false))
      expect(ica(store)?.items[0]).toMatchObject({
        category: 'Dairy',
        pantryItemId,
        pantryQuantity: 2.5,
      })
      expect(
        within(screen.getByRole('list', { name: 'Mejeri' })).getByRole('checkbox', {
          name: 'Mjölk',
        }),
      ).toBeInTheDocument()
    })

    it('sends an unknown category back unchanged on toggle', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([mjolk('Sauces')]))
      await userEvent.click(await screen.findByRole('checkbox', { name: 'Mjölk' }))
      await waitFor(() => expect(ica(store)?.items[0].isChecked).toBe(true))
      expect(ica(store)?.items[0].category).toBe('Sauces')
    })

    it('shows the current category in the sheet and keeps it when saving untouched or editing other fields', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withItems([{ ...mjolk('drygoods'), pantryItemId, pantryQuantity: 1 }]),
      )
      const dialog = await openMilk()
      expect(within(dialog).getByRole('combobox', { name: 'Kategori' })).toHaveTextContent(
        'Skafferi',
      )
      const quantity = within(dialog).getByLabelText('Mängd')
      await userEvent.clear(quantity)
      await userEvent.type(quantity, '3 l')
      await save(dialog)
      await waitFor(() => expect(ica(store)?.items[0].quantity).toBe('3 l'))
      expect(ica(store)?.items[0]).toMatchObject({
        category: 'DryGoods',
        pantryItemId,
        pantryQuantity: 1,
      })
    })

    it('saves a chosen category and moves the item to its group', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([mjolk(null)]))
      const dialog = await openMilk()
      expect(within(dialog).getByRole('combobox', { name: 'Kategori' })).toHaveTextContent(
        'Ingen kategori',
      )
      await pick(dialog, 'Mejeri')
      await save(dialog)
      expect(
        within(screen.getByRole('list', { name: 'Mejeri' })).getByRole('checkbox', {
          name: 'Mjölk',
        }),
      ).toBeInTheDocument()
      await waitFor(() => expect(ica(store)?.items[0].category).toBe('Dairy'))
    })

    it('shows the new category before the server replies', async () => {
      renderList(createFakeHouseholdHub(), withItems([mjolk(null)]))
      server.use(
        http.put(
          `${API_BASE_URL}/api/households/${ids.household}/grocery-lists/:listId/items/:itemId`,
          async () => {
            await delay('infinite')
            return HttpResponse.json({})
          },
        ),
      )
      const dialog = await openMilk()
      await pick(dialog, 'Dryck')
      await save(dialog)
      expect(
        within(screen.getByRole('list', { name: 'Dryck' })).getByRole('checkbox', {
          name: 'Mjölk',
        }),
      ).toBeInTheDocument()
    })

    it('"Ingen kategori" clears the category', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([mjolk('Dairy')]))
      const dialog = await openMilk()
      expect(within(dialog).getByRole('combobox', { name: 'Kategori' })).toHaveTextContent('Mejeri')
      await pick(dialog, 'Ingen kategori')
      await save(dialog)
      await waitFor(() => expect(ica(store)?.items[0].category).toBeNull())
      expect(screen.queryByRole('heading', { name: 'Mejeri' })).not.toBeInTheDocument()
    })

    it('keeps an unknown category unless the picker is used', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([mjolk('Sauces')]))
      const dialog = await openMilk()
      const picker = within(dialog).getByRole('combobox', { name: 'Kategori' })
      expect(picker).not.toHaveTextContent('Ingen kategori')
      expect(picker).not.toHaveTextContent('Sauces')
      await userEvent.click(picker)
      expect(screen.queryByRole('option', { selected: true })).not.toBeInTheDocument()
      await userEvent.keyboard('{Escape}')
      await userEvent.clear(within(dialog).getByLabelText('Vara'))
      await userEvent.type(within(dialog).getByLabelText('Vara'), 'Mjölk 3%')
      await save(dialog)
      await waitFor(() => expect(ica(store)?.items[0].name).toBe('Mjölk 3%'))
      expect(ica(store)?.items[0].category).toBe('Sauces')
    })

    it('adds an item with a category and resets the select to none', async () => {
      const { store } = renderList()
      const name = await screen.findByLabelText('Vara')
      const select = screen.getByRole('combobox', { name: 'Kategori' })
      await userEvent.type(name, 'Ost')
      await userEvent.click(select)
      await userEvent.click(await screen.findByRole('option', { name: 'Mejeri' }))
      expect(select).toHaveTextContent('Mejeri')
      await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
      expect(await screen.findByRole('list', { name: 'Mejeri' })).toBeInTheDocument()
      await waitFor(() => expect(name).toHaveFocus())
      expect(select).not.toHaveTextContent('Mejeri')
      expect(ica(store)?.items.at(-1)).toMatchObject({ name: 'Ost', category: 'Dairy' })

      await userEvent.type(name, 'Kaffe')
      await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
      await waitFor(() => expect(ica(store)?.items.at(-1)).toMatchObject({ name: 'Kaffe' }))
      expect(ica(store)?.items.at(-1)?.category).toBeNull()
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

    it('renames the list', async () => {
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
    })

    it('deletes the list after confirming and lands on the overview', async () => {
      const { store } = renderList()
      await userEvent.click(await screen.findByRole('button', { name: 'Fler val för listan' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Ta bort lista' }))
      const confirm = await screen.findByRole('alertdialog', { name: 'Ta bort lista?' })
      expect(confirm).toHaveTextContent('Listan ICA och alla varor i den tas bort.')
      await userEvent.click(within(confirm).getByRole('button', { name: 'Ta bort' }))
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Inköpslistor' }),
      ).toBeInTheDocument()
      expect(await screen.findByRole('link', { name: /Systemet/ })).toBeInTheDocument()
      expect(store.map((l) => l.name)).toEqual(['Systemet'])
      expect(screen.queryByText('Listan togs bort.')).not.toBeInTheDocument()
    })
  })

  describe('header', () => {
    it('links back to the overview and shows the subtitle of an active list', async () => {
      renderList(createFakeHouseholdHub(), { ...groceryListIcaDetail, shopperMemberId: ids.anna })
      expect(await screen.findByRole('link', { name: 'Alla listor' })).toHaveAttribute(
        'href',
        `/hushall/${ids.household}/inkopslistor`,
      )
      expect(await screen.findByText('ons 2 dec · 1 kvar · Anna handlar')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Klar med handlingen' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Byt lista/ })).not.toBeInTheDocument()
    })

    it('goes back to the overview from "Alla listor"', async () => {
      renderList()
      await userEvent.click(await screen.findByRole('link', { name: 'Alla listor' }))
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Inköpslistor' }),
      ).toBeInTheDocument()
    })
  })

  describe('completing', () => {
    it('asks for confirmation, completes and turns the list read-only', async () => {
      const { store } = renderList()
      await userEvent.click(await screen.findByRole('button', { name: 'Klar med handlingen' }))
      const confirm = await screen.findByRole('alertdialog', { name: 'Klar med handlingen?' })
      await userEvent.click(within(confirm).getByRole('button', { name: 'Avbryt' }))
      expect(store.find((l) => l.id === ids.groceryListIca)?.status).toBe('Active')
      expect(screen.getByLabelText('Vara')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Klar med handlingen' }))
      await userEvent.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Klar' }),
      )
      await waitFor(() => expect(screen.queryByLabelText('Vara')).not.toBeInTheDocument())
      expect(store.find((l) => l.id === ids.groceryListIca)?.status).toBe('Done')
      expect(screen.queryByRole('button', { name: 'Klar med handlingen' })).not.toBeInTheDocument()
      expect(screen.getByText(/· 2 varor · Klar av Erik/)).toBeInTheDocument()
    })

    it('turns an open list read-only on a GroceryListUpdated event', async () => {
      const { hub, live } = renderList()
      await screen.findByLabelText('Vara')
      await live()
      act(() =>
        hub.emit('GroceryListUpdated', {
          ...groceryListIca,
          status: 'Done',
          completedAtUtc: '2026-12-05T12:00:00Z',
          completedByMemberId: ids.anna,
        }),
      )
      await waitFor(() => expect(screen.queryByLabelText('Vara')).not.toBeInTheDocument())
      expect(screen.getByText(/lör 5 dec · 2 varor · Klar av Anna/)).toBeInTheDocument()
    })
  })

  describe('done list', () => {
    const doneIca: GroceryListDetailResponse = {
      ...groceryListIcaDetail,
      status: 'Done',
      completedAtUtc: '2026-12-05T12:00:00Z',
      completedByMemberId: ids.anna,
    }

    it('is read-only', async () => {
      renderList(createFakeHouseholdHub(), doneIca)
      expect(await screen.findByText('lör 5 dec · 2 varor · Klar av Anna')).toBeInTheDocument()
      expect(screen.queryByLabelText('Vara')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Lägg till' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Jag handlar' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Rensa' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Klar med handlingen' })).not.toBeInTheDocument()
      expect(screen.getByRole('checkbox', { name: 'Mjölk' })).toBeDisabled()
      expect(screen.getByRole('checkbox', { name: 'Bröd' })).toBeDisabled()
      expect(screen.queryByRole('button', { name: /^Flytta / })).not.toBeInTheDocument()
      await userEvent.click(screen.getByText('Mjölk'))
      expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).not.toBeInTheDocument()
    })

    it('can still be renamed and deleted from the menu', async () => {
      const { store } = renderList(createFakeHouseholdHub(), doneIca)
      await userEvent.click(await screen.findByRole('button', { name: 'Fler val för listan' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Byt namn' }))
      const dialog = await screen.findByRole('dialog', { name: 'Byt namn' })
      const name = within(dialog).getByLabelText('Namn')
      await userEvent.clear(name)
      await userEvent.type(name, 'Willys')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'Willys' })).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Fler val för listan' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Ta bort lista' }))
      const confirm = await screen.findByRole('alertdialog', { name: 'Ta bort lista?' })
      await userEvent.click(within(confirm).getByRole('button', { name: 'Ta bort' }))
      await waitFor(() => expect(store.map((l) => l.name)).toEqual(['Systemet']))
    })
  })
})

describe('GroceryListPage drag and drop', () => {
  let count = 0
  const dnd = (
    name: string,
    category: string | null,
    position: number,
    overrides: Partial<GroceryItemResponse> = {},
  ): GroceryItemResponse => ({
    ...groceryItemMilk,
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++count).padStart(12, '0')}`,
    name,
    category,
    position,
    quantity: null,
    createdAtUtc: `2026-12-02T09:${String(10 + count).padStart(2, '0')}:00Z`,
    ...overrides,
  })
  /** The id the list gives the category with that name. */
  const categoryId = (name: string) => `category-${name}`
  /** ICA with these items and a category for each category name they use. */
  const withItems = (items: GroceryItemResponse[]): GroceryListDetailResponse => ({
    ...groceryListIcaDetail,
    categories: [...new Set(items.flatMap((i) => (i.category ? [i.category] : [])))].map(
      (name, position) => ({
        id: categoryId(name),
        groceryListId: groceryListIcaDetail.id,
        name,
        position,
      }),
    ),
    items,
  })
  const names = (list: string) =>
    within(screen.getByRole('list', { name: list }))
      .getAllByRole('checkbox')
      .map((c) => c.getAttribute('aria-label'))
  const handle = (name: string) => screen.getByRole('button', { name: `Flytta ${name}` })
  const positionUrl = new RegExp(`/grocery-lists/[^/]+/items/[^/]+/position$`)
  /** The bodies of the MoveGroceryItem requests sent. */
  const moveRequests = () => {
    const bodies: unknown[] = []
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT' && positionUrl.test(new URL(request.url).pathname))
        void request
          .clone()
          .json()
          .then((body: unknown) => bodies.push(body))
    })
    return bodies
  }
  const announcement = () => document.querySelector('[aria-live="assertive"]')?.textContent

  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData()
  })
  afterEach(() => server.events.removeAllListeners())

  const dairy = () => [dnd('Mjölk', 'Dairy', 0), dnd('Ost', 'Dairy', 1), dnd('Yoghurt', 'Dairy', 2)]

  it('gives every unticked item a handle and the Avbockat section none', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([...dairy(), dnd('Gurka', 'Produce', 0), groceryItemBread]),
    )
    await screen.findByRole('heading', { name: 'Mejeri' })
    expect(screen.getAllByRole('button', { name: /^Flytta / }).map((b) => b.ariaLabel)).toEqual([
      'Flytta Gurka',
      'Flytta Mjölk',
      'Flytta Ost',
      'Flytta Yoghurt',
    ])
    expect(handle('Mjölk')).toHaveStyle({ touchAction: 'none' })
    expect(within(ticked()).queryByRole('button', { name: /^Flytta / })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Flytta Bröd/ })).not.toBeInTheDocument()
  })

  it('shows handles in the flat list too', async () => {
    renderList(createFakeHouseholdHub(), withItems([dnd('Mjölk', null, 0), groceryItemBread]))
    await within(await screen.findByRole('list', { name: 'Att köpa' })).findByRole('checkbox', {
      name: 'Mjölk',
    })
    expect(handle('Mjölk')).toBeInTheDocument()
  })

  it('keyboard: moves an item up inside its category, announces and saves the server index', async () => {
    const [mjolk, ost, yoghurt] = dairy()
    const { store } = renderList(
      createFakeHouseholdHub(),
      // A ticked item sits between the unticked ones: it counts in the server group.
      withItems([
        mjolk,
        dnd('Smör', 'Dairy', 1, { isChecked: true }),
        { ...ost, position: 2 },
        { ...yoghurt, position: 3 },
      ]),
    )
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Mejeri' })
    expect(names('Mejeri')).toEqual(['Mjölk', 'Ost', 'Yoghurt'])
    handle('Yoghurt').focus()
    await userEvent.keyboard(' ')
    expect(announcement()).toContain('Yoghurt vald, plats 3 av 3 i Mejeri')
    expect(screen.queryByRole('textbox', { name: 'Vara' })).not.toBeInTheDocument()
    await userEvent.keyboard('{ArrowUp}')
    expect(announcement()).toBe('Yoghurt, plats 2 av 3 i Mejeri')
    // Nothing is saved or reordered until the drop.
    expect(names('Mejeri')).toEqual(['Mjölk', 'Ost', 'Yoghurt'])
    await userEvent.keyboard('{Enter}')
    expect(announcement()).toBe('Yoghurt flyttad, plats 2 av 3 i Mejeri')
    expect(names('Mejeri')).toEqual(['Mjölk', 'Yoghurt', 'Ost'])
    await waitFor(() => expect(handle('Yoghurt')).toHaveFocus())
    expect(screen.getByRole('textbox', { name: 'Vara' })).toBeVisible()
    await waitFor(() =>
      expect(requests).toEqual([{ categoryId: categoryId('Dairy'), position: 2 }]),
    )
    await waitFor(() =>
      expect(
        store[1].items.filter((i) => i.category === 'Dairy').map((i) => `${i.name}:${i.position}`),
      ).toEqual(expect.arrayContaining(['Mjölk:0', 'Smör:1', 'Yoghurt:2', 'Ost:3'])),
    )
    expect(names('Mejeri')).toEqual(['Mjölk', 'Yoghurt', 'Ost'])
  })

  it('keyboard: moves an item into the neighbouring category and sends its value and index', async () => {
    const { store } = renderList(
      createFakeHouseholdHub(),
      withItems([
        dnd('Gurka', 'Produce', 0),
        dnd('Äpple', 'Produce', 1),
        dnd('Mjölk', 'Dairy', 0),
        dnd('Ost', 'Dairy', 1),
      ]),
    )
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Mejeri' })
    handle('Mjölk').focus()
    await userEvent.keyboard('{Enter}{ArrowUp}')
    expect(announcement()).toBe('Mjölk, plats 3 av 3 i Frukt & grönt')
    await userEvent.keyboard('{ArrowUp}')
    expect(announcement()).toBe('Mjölk, plats 2 av 3 i Frukt & grönt')
    await userEvent.keyboard('{Enter}')
    expect(names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk', 'Äpple'])
    expect(names('Mejeri')).toEqual(['Ost'])
    await waitFor(() =>
      expect(requests).toEqual([{ categoryId: categoryId('Produce'), position: 1 }]),
    )
    await waitFor(() => expect(handle('Mjölk')).toHaveFocus())
    await waitFor(() =>
      expect(store[1].items.map((i) => `${i.name}:${i.category}:${i.position}`).sort()).toEqual([
        'Gurka:Produce:0',
        'Mjölk:Produce:1',
        'Ost:Dairy:0',
        'Äpple:Produce:2',
      ]),
    )
    expect(names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk', 'Äpple'])
  })

  it('keyboard: moving into Utan kategori sends null', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([
        dnd('Mjölk', 'Dairy', 0),
        dnd('Ost', 'Dairy', 1),
        dnd('Tvättmedel', null, 0),
        dnd('Såpa', null, 1),
      ]),
    )
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Utan kategori' })
    handle('Mjölk').focus()
    await userEvent.keyboard(' {ArrowDown}{ArrowDown}')
    expect(announcement()).toBe('Mjölk, plats 1 av 3 i Utan kategori')
    await userEvent.keyboard(' ')
    expect(names('Utan kategori')).toEqual(['Mjölk', 'Tvättmedel', 'Såpa'])
    await waitFor(() => expect(requests).toEqual([{ categoryId: null, position: 0 }]))
  })

  it('keyboard: a move inside the flat list keeps the raw category', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([dnd('Ketchup', 'Sauces', 0), dnd('Senap', 'Sauces', 1)]),
    )
    const requests = moveRequests()
    await screen.findByRole('list', { name: 'Att köpa' })
    handle('Senap').focus()
    await userEvent.keyboard(' {ArrowUp}')
    expect(announcement()).toBe('Senap, plats 1 av 2')
    await userEvent.keyboard('{Enter}')
    expect(names('Att köpa')).toEqual(['Senap', 'Ketchup'])
    await waitFor(() =>
      expect(requests).toEqual([{ categoryId: categoryId('Sauces'), position: 0 }]),
    )
  })

  it('keyboard: the top of the list stops, and putting the item back sends nothing', async () => {
    renderList(createFakeHouseholdHub(), withItems(dairy()))
    const requests = moveRequests()
    await screen.findByRole('list', { name: 'Mejeri' })
    handle('Mjölk').focus()
    await userEvent.keyboard(' {ArrowUp}{ArrowDown}{ArrowUp}{Enter}')
    expect(announcement()).toBe('Mjölk ligger kvar, plats 1 av 3 i Mejeri')
    // Give a request the chance to show up before asserting there is none.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(requests).toEqual([])
    expect(names('Mejeri')).toEqual(['Mjölk', 'Ost', 'Yoghurt'])
  })

  it('keyboard: Escape cancels without a request and brings the form back', async () => {
    renderList(createFakeHouseholdHub(), withItems([...dairy(), dnd('Gurka', 'Produce', 0)]))
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Mejeri' })
    handle('Mjölk').focus()
    await userEvent.keyboard(' {ArrowDown}{ArrowDown}')
    expect(announcement()).toBe('Mjölk, plats 3 av 3 i Mejeri')
    await userEvent.keyboard('{Escape}')
    expect(announcement()).toBe('Flytten avbröts, Mjölk ligger kvar, plats 1 av 3 i Mejeri')
    expect(handle('Mjölk')).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Vara' })).toBeVisible()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(requests).toEqual([])
    expect(names('Mejeri')).toEqual(['Mjölk', 'Ost', 'Yoghurt'])
  })

  it('a failed move restores the previous order of both categories and shows a toast', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([dnd('Gurka', 'Produce', 0), dnd('Mjölk', 'Dairy', 0), dnd('Ost', 'Dairy', 1)]),
    )
    server.use(
      http.put(positionUrl, async () => {
        await delay(100)
        return HttpResponse.json({ status: 500 }, { status: 500 })
      }),
    )
    await screen.findByRole('heading', { name: 'Mejeri' })
    handle('Mjölk').focus()
    await userEvent.keyboard(' {ArrowUp}{Enter}')
    // The optimistic order shows first ...
    await waitFor(() => expect(names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk']))
    expect(names('Mejeri')).toEqual(['Ost'])
    // ... then the failure puts both categories back.
    expect(await screen.findByText('Något gick fel. Försök igen.')).toBeInTheDocument()
    await waitFor(() => expect(names('Mejeri')).toEqual(['Mjölk', 'Ost']))
    expect(names('Frukt & grönt')).toEqual(['Gurka'])
  })

  it('does not tick or open an item right after a drop', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-05T10:00:00Z') })
    try {
      renderList(createFakeHouseholdHub(), withItems(dairy()))
      await screen.findByRole('list', { name: 'Mejeri' })
      handle('Mjölk').focus()
      await userEvent.keyboard(' {ArrowDown}{Enter}')
      vi.setSystemTime(new Date('2026-12-05T10:00:00.200Z'))
      await userEvent.click(screen.getByRole('checkbox', { name: 'Mjölk' }))
      await userEvent.click(screen.getByRole('button', { name: /^Mjölk/ }))
      expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).not.toBeInTheDocument()
      expect(screen.getByRole('checkbox', { name: 'Mjölk' })).not.toBeChecked()
      vi.setSystemTime(new Date('2026-12-05T10:00:00.400Z'))
      await userEvent.click(screen.getByRole('checkbox', { name: 'Mjölk' }))
      expect(screen.getByRole('checkbox', { name: 'Mjölk' })).toBeChecked()
    } finally {
      vi.useRealTimers()
    }
  })
})
