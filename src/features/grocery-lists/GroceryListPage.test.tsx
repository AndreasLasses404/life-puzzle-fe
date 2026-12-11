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
  groceryItemBread,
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
