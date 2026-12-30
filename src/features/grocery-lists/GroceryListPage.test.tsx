import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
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

/** The fixture list has no categories, so its unticked items are all in Utan kategori. */
/** The default ICA fixture with a Mejeri category, so it has a category add form. */
const icaWithMejeri: GroceryListDetailResponse = {
  ...groceryListIcaDetail,
  categories: [
    {
      id: 'cccccccc-cccc-4ccc-8ccc-000000000101',
      groceryListId: groceryListIcaDetail.id,
      name: 'Mejeri',
      position: 0,
    },
  ],
}
const toBuy = () => screen.getByRole('list', { name: 'Utan kategori' })

describe('GroceryListPage', () => {
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData()
  })

  it('shows unticked and ticked items together in their category', async () => {
    renderList()
    expect(await screen.findByRole('heading', { level: 1, name: 'ICA' })).toBeInTheDocument()
    expect(within(toBuy()).getByRole('checkbox', { name: 'Mjölk' })).not.toBeChecked()
    expect(within(toBuy()).getByText('2 l')).toBeInTheDocument()
    expect(within(toBuy()).getByRole('checkbox', { name: 'Bröd' })).toBeChecked()
    expect(screen.queryByRole('heading', { name: /Avbockat/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Avbockat' })).not.toBeInTheDocument()
  })

  it('shows how many are left under the heading', async () => {
    renderList()
    await screen.findByRole('heading', { level: 1, name: 'ICA' })
    expect(screen.getByText(/· 1 kvar ·/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mjölk' }))
    expect(screen.getByText(/· 0 kvar ·/)).toBeInTheDocument()
  })

  it('ticking keeps the item in its place, struck through, immediately', async () => {
    renderList()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mjölk' }))
    expect(within(toBuy()).getByRole('checkbox', { name: 'Mjölk' })).toBeChecked()
    const order = within(toBuy())
      .getAllByRole('checkbox')
      .map((c) => c.getAttribute('aria-label'))
    expect(order).toEqual(['Mjölk', 'Bröd'])
    expect(screen.queryByRole('heading', { name: /Avbockat/ })).not.toBeInTheDocument()
  })

  it('ticking an item in a named category keeps it there, checked, in the same place', async () => {
    const mejeri = (item: GroceryItemResponse) => ({ ...item, category: 'Mejeri' })
    renderList(createFakeHouseholdHub(), {
      ...icaWithMejeri,
      items: [
        mejeri(groceryItemMilk),
        {
          ...mejeri(groceryItemMilk),
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8',
          name: 'Ost',
          position: 1,
        },
        {
          ...mejeri(groceryItemMilk),
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9',
          name: 'Smör',
          position: 2,
        },
      ],
    })
    const list = async () => await screen.findByRole('list', { name: 'Mejeri' })
    const order = () =>
      within(screen.getByRole('list', { name: 'Mejeri' }))
        .getAllByRole('checkbox')
        .map((c) => c.getAttribute('aria-label'))
    await list()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ost' }))
    expect(
      within(screen.getByRole('list', { name: 'Mejeri' })).getByRole('checkbox', { name: 'Ost' }),
    ).toBeChecked()
    expect(order()).toEqual(['Mjölk', 'Ost', 'Smör'])
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ost' }))
    expect(screen.getByRole('checkbox', { name: 'Ost' })).not.toBeChecked()
    expect(order()).toEqual(['Mjölk', 'Ost', 'Smör'])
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
    const category = (name: string, position: number) => ({
      id: `cccccccc-cccc-4ccc-8ccc-${String(position + 101).padStart(12, '0')}`,
      groceryListId: groceryListIcaDetail.id,
      name,
      position,
    })
    /** ICA with these items and categories (names in order). */
    const withItems = (
      items: GroceryListDetailResponse['items'],
      categories: string[] = [],
      overrides: Partial<GroceryListDetailResponse> = {},
    ): GroceryListDetailResponse => ({
      ...groceryListIcaDetail,
      categories: categories.map(category),
      items,
      ...overrides,
    })
    const mjolk = (category: string | null, overrides: Partial<GroceryItemResponse> = {}) => ({
      ...groceryItemMilk,
      category,
      ...overrides,
    })
    const ica = (store: ReturnType<typeof renderList>['store']) =>
      store.find((l) => l.id === ids.groceryListIca)
    const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!
    const newCategory = () => screen.getByRole('textbox', { name: 'Ny kategori' })
    const addCategoryButton = () => screen.getByRole('button', { name: 'Kategori' })
    const removeButton = (name: string) =>
      screen.queryByRole('button', { name: `Ta bort den tomma kategorin ${name}` })
    const categoryUrl = new RegExp(`/grocery-lists/[^/]+/categories(/[^/]+)?$`)
    /** Method and body of every category request sent. */
    const categoryRequests = () => {
      const sent: string[] = []
      server.events.on('request:start', ({ request }) => {
        if (categoryUrl.test(new URL(request.url).pathname)) sent.push(request.method)
      })
      return sent
    }
    afterEach(() => server.events.removeAllListeners())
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
    const names = (list: string) =>
      within(screen.getByRole('list', { name: list }))
        .getAllByRole('checkbox')
        .map((c) => c.getAttribute('aria-label'))

    it('shows every category in order, empty ones included, with unmatched items last', async () => {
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
        withItems(
          [
            item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'Tvättmedel', null),
            item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 'Pasta', 'Skafferi'),
            item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', 'Gurka', 'Frukt & grönt'),
            item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', 'Ketchup', 'Såser'),
            item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7', 'Tomat', 'frukt & grönt'),
            groceryItemBread,
          ],
          ['Frukt & grönt', 'Fryst', 'Skafferi'],
        ),
      )
      await screen.findByRole('heading', { level: 1, name: 'ICA' })
      expect(headings()).toEqual(['Frukt & grönt', 'Fryst', 'Skafferi', 'Utan kategori'])
      expect(names('Frukt & grönt')).toEqual(['Gurka', 'Tomat'])
      expect(names('Skafferi')).toEqual(['Pasta'])
      // The ticked item stays in its place (by position, then age) among the uncategorised.
      expect(names('Utan kategori')).toEqual(['Tvättmedel', 'Ketchup', 'Bröd'])
      expect(within(section('Utan kategori')).queryByText(/kvar|Tom|Allt klart/)).toBeNull()
      expect(
        within(section('Utan kategori')).queryByRole('button', { name: /^Ta bort/ }),
      ).toBeNull()
      // The ticked item is checked and not counted as left.
      expect(
        within(screen.getByRole('list', { name: 'Utan kategori' })).getByRole('checkbox', {
          name: 'Bröd',
        }),
      ).toBeChecked()
      expect(screen.getByText(/· 5 kvar ·/)).toBeInTheDocument()
    })

    it('shows Tom, N kvar or Allt klart for each category', async () => {
      renderList(
        createFakeHouseholdHub(),
        withItems(
          [
            mjolk('Mejeri'),
            { ...groceryItemBread, category: 'Mejeri' },
            { ...groceryItemBread, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9', category: 'Bröd' },
          ],
          ['Mejeri', 'Bröd', 'Fryst'],
        ),
      )
      await screen.findByRole('heading', { name: 'Mejeri' })
      expect(within(section('Mejeri')).getByText('1 kvar')).toBeInTheDocument()
      expect(within(section('Bröd')).getByText('Allt klart')).toBeInTheDocument()
      expect(within(section('Fryst')).getByText('Tom')).toBeInTheDocument()
    })

    it('frames each category, empty and uncategorised ones included, and no Avbockat section', async () => {
      renderList(
        createFakeHouseholdHub(),
        withItems(
          [
            mjolk('Mejeri'),
            mjolk(null, { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8' }),
            groceryItemBread,
          ],
          ['Mejeri', 'Fryst'],
        ),
      )
      await screen.findByRole('heading', { name: 'Mejeri' })
      expect(section('Mejeri')).toHaveAttribute('data-category-frame')
      expect(section('Fryst')).toHaveAttribute('data-category-frame')
      expect(section('Utan kategori')).toHaveAttribute('data-category-frame')
      expect(section('Mejeri')).toHaveClass('border', 'border-border', 'rounded-[24px]')
      expect(screen.queryByRole('heading', { name: /Avbockat/ })).not.toBeInTheDocument()
    })

    it('offers × only on categories without items, ticked ones included', async () => {
      renderList(
        createFakeHouseholdHub(),
        withItems(
          [mjolk('Mejeri'), { ...groceryItemBread, category: 'Bröd' }],
          ['Mejeri', 'Bröd', 'Fryst'],
        ),
      )
      await screen.findByRole('heading', { name: 'Fryst' })
      expect(removeButton('Fryst')).toBeInTheDocument()
      expect(removeButton('Mejeri')).not.toBeInTheDocument()
      expect(removeButton('Bröd')).not.toBeInTheDocument()
    })

    it('removes an empty category', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withItems([mjolk('Mejeri')], ['Mejeri', 'Fryst']),
      )
      await userEvent.click((await screen.findByRole('button', { name: /tomma kategorin Fryst/ }))!)
      expect(screen.queryByRole('heading', { name: 'Fryst' })).not.toBeInTheDocument()
      await waitFor(() => expect(ica(store)?.categories.map((c) => c.name)).toEqual(['Mejeri']))
    })

    it('brings a category back with a toast when removing it fails', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([], ['Fryst']))
      server.use(
        http.delete(categoryUrl, () =>
          HttpResponse.json(
            { status: 409, errorCode: 'GroceryCategory.NotEmpty' },
            { status: 409 },
          ),
        ),
      )
      await userEvent.click((await screen.findByRole('button', { name: /tomma kategorin Fryst/ }))!)
      expect(await screen.findByText('Kunde inte ta bort kategorin.')).toBeInTheDocument()
      expect(await screen.findByRole('heading', { name: 'Fryst' })).toBeInTheDocument()
      expect(ica(store)?.categories.map((c) => c.name)).toEqual(['Fryst'])
    })

    describe('renaming', () => {
      const renameButton = (name: string) =>
        screen.queryByRole('button', { name: `Byt namn på kategorin ${name}` })

      it('renames a category through the sheet; its items, ticked ones too, stay under it', async () => {
        const { store } = renderList(
          createFakeHouseholdHub(),
          withItems(
            [
              mjolk('Mejeri'),
              { ...groceryItemBread, category: 'Mejeri' },
              mjolk('Frukt', { id: 'x' }),
            ],
            ['Mejeri', 'Frukt'],
          ),
        )
        await screen.findByRole('heading', { name: 'Mejeri' })
        await userEvent.click(renameButton('Mejeri')!)
        const dialog = await screen.findByRole('dialog', { name: 'Byt namn på kategorin' })
        const field = within(dialog).getByRole('textbox', { name: 'Namn' })
        expect(field).toHaveValue('Mejeri')
        // At most 50 characters: a longer name is refused in the sheet, without a request.
        await userEvent.clear(field)
        await userEvent.type(field, 'x'.repeat(51))
        await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
        expect(await within(dialog).findByText('Högst 50 tecken')).toBeInTheDocument()
        await userEvent.clear(field)
        await userEvent.type(field, 'Kyl')
        await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
        await waitFor(() =>
          expect(
            screen.queryByRole('dialog', { name: 'Byt namn på kategorin' }),
          ).not.toBeInTheDocument(),
        )
        expect(headings()).toEqual(['Kyl', 'Frukt'])
        expect(screen.queryByRole('heading', { name: 'Mejeri' })).not.toBeInTheDocument()
        expect(names('Kyl')).toEqual(['Mjölk', 'Bröd'])
        expect(screen.queryByRole('heading', { name: 'Utan kategori' })).not.toBeInTheDocument()
        expect(ica(store)?.categories.map((c) => c.name)).toEqual(['Kyl', 'Frukt'])
      })

      it('keeps the sheet open and shows the error when the name is already taken', async () => {
        const { store } = renderList(
          createFakeHouseholdHub(),
          withItems([mjolk('Mejeri')], ['Mejeri', 'Frukt']),
        )
        await screen.findByRole('heading', { name: 'Mejeri' })
        await userEvent.click(renameButton('Mejeri')!)
        const dialog = await screen.findByRole('dialog', { name: 'Byt namn på kategorin' })
        const field = within(dialog).getByRole('textbox', { name: 'Namn' })
        await userEvent.clear(field)
        await userEvent.type(field, 'frukt')
        await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
        expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
        expect(screen.getByRole('dialog', { name: 'Byt namn på kategorin' })).toBeInTheDocument()
        expect(ica(store)?.categories.map((c) => c.name)).toEqual(['Mejeri', 'Frukt'])
        await userEvent.keyboard('{Escape}')
        await waitFor(() =>
          expect(
            screen.queryByRole('dialog', { name: 'Byt namn på kategorin' }),
          ).not.toBeInTheDocument(),
        )
        expect(headings()).toEqual(['Mejeri', 'Frukt'])
      })

      it('is not offered on Utan kategori', async () => {
        renderList(createFakeHouseholdHub(), withItems([mjolk(null)], ['Mejeri']))
        await screen.findByRole('heading', { name: 'Utan kategori' })
        expect(renameButton('Mejeri')).toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: /^Byt namn på kategorin/ })).toHaveLength(1)
      })

      it('is not offered on a done list', async () => {
        renderList(
          createFakeHouseholdHub(),
          withItems([mjolk('Mejeri')], ['Mejeri'], {
            status: 'Done',
            completedAtUtc: '2026-12-05T12:00:00Z',
            completedByMemberId: ids.anna,
          }),
        )
        await screen.findByRole('heading', { name: 'Mejeri' })
        expect(renameButton('Mejeri')).not.toBeInTheDocument()
      })
    })

    it('adds a trimmed category at the end and clears the field', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([], ['Mejeri']))
      await screen.findByRole('heading', { name: 'Mejeri' })
      expect(newCategory()).toHaveAttribute('placeholder', 'Ny kategori, t.ex. Mejeri')
      await userEvent.type(newCategory(), '  Frukt & grönt ')
      await userEvent.click(addCategoryButton())
      expect(newCategory()).toHaveValue('')
      expect(await screen.findByRole('heading', { name: 'Frukt & grönt' })).toBeInTheDocument()
      expect(headings()).toEqual(['Mejeri', 'Frukt & grönt'])
      expect(within(section('Frukt & grönt')).getByText('Tom')).toBeInTheDocument()
      expect(ica(store)?.categories.map((c) => c.name)).toEqual(['Mejeri', 'Frukt & grönt'])
    })

    it('sends nothing for a blank name or one the list already has', async () => {
      renderList(createFakeHouseholdHub(), withItems([], ['Mejeri']))
      const requests = categoryRequests()
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(newCategory(), '   ')
      await userEvent.click(addCategoryButton())
      await userEvent.clear(newCategory())
      await userEvent.type(newCategory(), ' mejeri {Enter}')
      expect(newCategory()).toHaveValue('')
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(requests).toEqual([])
      expect(headings()).toEqual(['Mejeri'])
    })

    it('shows a toast and the server state when adding fails', async () => {
      renderList(createFakeHouseholdHub(), withItems([], ['Mejeri']))
      server.use(
        http.post(categoryUrl, () =>
          HttpResponse.json(
            { status: 409, errorCode: 'GroceryCategory.Conflict' },
            { status: 409 },
          ),
        ),
      )
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(newCategory(), 'Fryst{Enter}')
      expect(await screen.findByText('Kunde inte lägga till kategorin.')).toBeInTheDocument()
      expect(headings()).toEqual(['Mejeri'])
    })

    it('shows the empty-state text when the list has no categories', async () => {
      renderList()
      expect(
        await screen.findByText(
          'Börja med att lägga till en kategori ovan, till exempel Frukt & grönt, och lägg sedan till varor i den.',
        ),
      ).toBeInTheDocument()
      // Uncategorised items still show below it.
      expect(within(toBuy()).getByRole('checkbox', { name: 'Mjölk' })).toBeInTheDocument()
    })

    it('shows categories made by others without a reload', async () => {
      const { hub, live } = renderList(createFakeHouseholdHub(), withItems([], ['Mejeri']))
      await screen.findByRole('heading', { name: 'Mejeri' })
      await live()
      act(() => hub.emit('GroceryCategoryCreated', category('Fryst', 1)))
      expect(await screen.findByRole('heading', { name: 'Fryst' })).toBeInTheDocument()
      act(() =>
        hub.emit('GroceryCategoryDeleted', {
          householdId: ids.household,
          groceryListId: ids.groceryListIca,
          id: category('Mejeri', 0).id,
        }),
      )
      await waitFor(() => expect(headings()).toEqual(['Fryst']))
    })

    it('on a done list shows categories and statuses but no way to change them', async () => {
      renderList(
        createFakeHouseholdHub(),
        withItems([mjolk('Mejeri')], ['Mejeri', 'Fryst'], {
          status: 'Done',
          completedAtUtc: '2026-12-05T12:00:00Z',
          completedByMemberId: ids.anna,
        }),
      )
      await screen.findByRole('heading', { name: 'Fryst' })
      expect(within(section('Fryst')).getByText('Tom')).toBeInTheDocument()
      expect(within(section('Mejeri')).getByText('1 kvar')).toBeInTheDocument()
      expect(section('Fryst')).toHaveAttribute('data-category-frame')
      expect(section('Mejeri')).toHaveAttribute('data-category-frame')
      expect(screen.queryByRole('textbox', { name: 'Ny kategori' })).not.toBeInTheDocument()
      expect(removeButton('Fryst')).not.toBeInTheDocument()
    })

    it('keeps the category and pantry link when an item is checked and unchecked', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withItems([mjolk('Mejeri', { pantryItemId, pantryQuantity: 2.5 })], ['Mejeri']),
      )
      await userEvent.click(await screen.findByRole('checkbox', { name: 'Mjölk' }))
      await waitFor(() => expect(ica(store)?.items[0].isChecked).toBe(true))
      expect(ica(store)?.items[0]).toMatchObject({
        category: 'Mejeri',
        pantryItemId,
        pantryQuantity: 2.5,
      })
      await userEvent.click(await screen.findByRole('checkbox', { name: 'Mjölk' }))
      await waitFor(() => expect(ica(store)?.items[0].isChecked).toBe(false))
      expect(names('Mejeri')).toEqual(['Mjölk'])
    })

    it('offers Ingen kategori and the list categories in order in the item sheet picker', async () => {
      renderList(createFakeHouseholdHub(), withItems([mjolk(null)], ['Mejeri', 'Fryst']))
      await screen.findByRole('heading', { name: 'Mejeri' })
      const dialog = await openMilk()
      await userEvent.click(within(dialog).getByRole('combobox', { name: 'Kategori' }))
      expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
        'Ingen kategori',
        'Mejeri',
        'Fryst',
      ])
    })

    it('saves a chosen category and moves the item to its section', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([mjolk(null)], ['Mejeri']))
      const dialog = await openMilk()
      expect(within(dialog).getByRole('combobox', { name: 'Kategori' })).toHaveTextContent(
        'Ingen kategori',
      )
      await pick(dialog, 'Mejeri')
      await save(dialog)
      expect(names('Mejeri')).toEqual(['Mjölk'])
      await waitFor(() => expect(ica(store)?.items[0].category).toBe('Mejeri'))
    })

    it('keeps a category named "none" apart from Ingen kategori and Utan kategori', async () => {
      const { store } = renderList(createFakeHouseholdHub(), withItems([mjolk(null)], ['none']))
      const dialog = await openMilk()
      await pick(dialog, 'none')
      await save(dialog)
      expect(names('none')).toEqual(['Mjölk'])
      expect(screen.queryByRole('heading', { name: 'Utan kategori' })).not.toBeInTheDocument()
      await waitFor(() => expect(ica(store)?.items[0].category).toBe('none'))
    })

    it('"Ingen kategori" clears the category', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withItems([mjolk('Mejeri')], ['Mejeri']),
      )
      const dialog = await openMilk()
      expect(within(dialog).getByRole('combobox', { name: 'Kategori' })).toHaveTextContent('Mejeri')
      await pick(dialog, 'Ingen kategori')
      await save(dialog)
      await waitFor(() => expect(ica(store)?.items[0].category).toBeNull())
      expect(names('Utan kategori')).toEqual(['Mjölk'])
    })

    it('keeps a category the list does not have unless the picker is used', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withItems([mjolk('Såser')], ['Mejeri']),
      )
      const dialog = await openMilk()
      const picker = within(dialog).getByRole('combobox', { name: 'Kategori' })
      expect(picker).not.toHaveTextContent('Ingen kategori')
      await userEvent.clear(within(dialog).getByLabelText('Vara'))
      await userEvent.type(within(dialog).getByLabelText('Vara'), 'Mjölk 3%')
      await save(dialog)
      await waitFor(() => expect(ica(store)?.items[0].name).toBe('Mjölk 3%'))
      expect(ica(store)?.items[0].category).toBe('Såser')
    })
  })

  describe('adding items inside a category', () => {
    const withCategories = (
      items: GroceryListDetailResponse['items'],
      categories: string[],
      overrides: Partial<GroceryListDetailResponse> = {},
    ): GroceryListDetailResponse => ({
      ...groceryListIcaDetail,
      categories: categories.map((name, position) => ({
        id: `cccccccc-cccc-4ccc-8ccc-${String(position + 101).padStart(12, '0')}`,
        groceryListId: groceryListIcaDetail.id,
        name,
        position,
      })),
      items,
      ...overrides,
    })
    const inMejeri = (name: string, overrides: Partial<GroceryItemResponse> = {}) => ({
      ...groceryItemMilk,
      id: `aaaaaaaa-aaaa-4aaa-8aaa-${name.length.toString().padStart(12, '0')}`,
      name,
      category: 'Mejeri',
      quantity: null,
      ...overrides,
    })
    const ica = (store: ReturnType<typeof renderList>['store']) =>
      store.find((l) => l.id === ids.groceryListIca)
    const section = (name: string) => screen.getByRole('heading', { name }).closest('section')!
    const form = (category: string) =>
      within(section(category)).getByRole('textbox', { name: `Lägg till vara i ${category}` })
    const addButton = (category: string) =>
      within(section(category)).queryByRole('button', { name: 'Lägg till' })
    const itemPosts = () => {
      const bodies: unknown[] = []
      server.events.on('request:start', ({ request }) => {
        if (request.method === 'POST' && /\/items$/.test(new URL(request.url).pathname))
          void request
            .clone()
            .json()
            .then((body: unknown) => bodies.push(body))
      })
      return bodies
    }
    /** Lets a request show up (or not) before asserting on what was sent. */
    const settle = () => new Promise((resolve) => setTimeout(resolve, 50))
    afterEach(() => server.events.removeAllListeners())

    it('removes the top add row but keeps Ny kategori', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri']))
      await screen.findByRole('heading', { name: 'Mejeri' })
      expect(screen.queryByLabelText('Vara')).not.toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: 'Kategori' })).not.toBeInTheDocument()
      expect(screen.queryByPlaceholderText('Mängd')).not.toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Ny kategori' })).toBeInTheDocument()
    })

    it('gives every named category an add field, empty ones included, but not Utan kategori', async () => {
      renderList(
        createFakeHouseholdHub(),
        withCategories(
          [inMejeri('Mjölk'), inMejeri('Tvättmedel', { category: null, position: 1 })],
          ['Mejeri', 'Fryst'],
        ),
      )
      await screen.findByRole('heading', { name: 'Utan kategori' })
      for (const category of ['Mejeri', 'Fryst']) {
        const input = form(category)
        expect(input).toHaveAttribute('placeholder', `Lägg till i ${category}`)
        // After the item list in document order.
        const list = within(section(category)).queryByRole('list')
        if (list) expect(list.compareDocumentPosition(input)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      }
      expect(within(section('Utan kategori')).queryByRole('textbox')).not.toBeInTheDocument()
      expect(screen.getAllByRole('textbox', { name: /^Lägg till vara i / })).toHaveLength(2)
    })

    it('adds to the category, clears the field and keeps focus', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withCategories([], ['Mejeri', 'Fryst']),
      )
      const bodies = itemPosts()
      await screen.findByRole('heading', { name: 'Mejeri' })
      const input = form('Mejeri')
      await userEvent.type(input, '  Ost ')
      await userEvent.click(within(section('Mejeri')).getByRole('button', { name: 'Lägg till' }))
      expect(
        await within(section('Mejeri')).findByRole('checkbox', { name: 'Ost' }),
      ).toBeInTheDocument()
      await waitFor(() => expect(input).toHaveFocus())
      expect(input).toHaveValue('')
      expect(addButton('Mejeri')).not.toBeInTheDocument()
      expect(within(section('Fryst')).queryByRole('checkbox')).not.toBeInTheDocument()
      expect(bodies).toEqual([{ name: 'Ost', quantity: null, category: 'Mejeri' }])
      expect(ica(store)?.items.at(-1)).toMatchObject({ name: 'Ost', category: 'Mejeri' })
    })

    it('adds with Enter and goes on adding several in a row', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri']))
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(form('Mejeri'), 'Ost{Enter}')
      await within(section('Mejeri')).findByRole('checkbox', { name: 'Ost' })
      await userEvent.type(form('Mejeri'), 'Smör{Enter}')
      expect(
        await within(section('Mejeri')).findByRole('checkbox', { name: 'Smör' }),
      ).toBeInTheDocument()
    })

    it('shows the Lägg till button only while there is text', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri', 'Fryst']))
      await screen.findByRole('heading', { name: 'Mejeri' })
      expect(addButton('Mejeri')).not.toBeInTheDocument()
      await userEvent.type(form('Mejeri'), '   ')
      expect(addButton('Mejeri')).not.toBeInTheDocument()
      await userEvent.type(form('Mejeri'), 'a')
      expect(addButton('Mejeri')).toBeInTheDocument()
      expect(addButton('Fryst')).not.toBeInTheDocument()
      await userEvent.clear(form('Mejeri'))
      expect(addButton('Mejeri')).not.toBeInTheDocument()
    })

    it('sends nothing for a blank name', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri']))
      const bodies = itemPosts()
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(form('Mejeri'), '   {Enter}')
      await userEvent.type(form('Mejeri'), '{Enter}')
      await settle()
      expect(bodies).toEqual([])
    })

    it('skips a name already in the category, ignoring case, ticked items included', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withCategories(
          [inMejeri('Mjölk'), inMejeri('Smör', { isChecked: true, position: 1 })],
          ['Mejeri'],
        ),
      )
      const bodies = itemPosts()
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(form('Mejeri'), ' mJÖLK {Enter}')
      expect(form('Mejeri')).toHaveValue('')
      await userEvent.type(form('Mejeri'), 'smör{Enter}')
      expect(form('Mejeri')).toHaveValue('')
      await settle()
      expect(bodies).toEqual([])
      expect(ica(store)?.items).toHaveLength(2)
    })

    it('adds the same name in another category', async () => {
      const { store } = renderList(
        createFakeHouseholdHub(),
        withCategories([inMejeri('Mjölk')], ['Mejeri', 'Fryst']),
      )
      await screen.findByRole('heading', { name: 'Fryst' })
      await userEvent.type(form('Fryst'), 'mjölk{Enter}')
      expect(
        await within(section('Fryst')).findByRole('checkbox', { name: 'mjölk' }),
      ).toBeInTheDocument()
      expect(ica(store)?.items.at(-1)).toMatchObject({ name: 'mjölk', category: 'Fryst' })
    })

    it('rejects a name over 200 characters', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri']))
      const bodies = itemPosts()
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.click(form('Mejeri'))
      await userEvent.paste('a'.repeat(201))
      await userEvent.keyboard('{Enter}')
      expect(within(section('Mejeri')).getByText('Högst 200 tecken')).toBeInTheDocument()
      await settle()
      expect(bodies).toEqual([])
      await userEvent.type(form('Mejeri'), 'b')
      expect(screen.queryByText('Högst 200 tecken')).not.toBeInTheDocument()
    })

    it('keeps the text and shows Listan är full in that category on 409', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri', 'Fryst']))
      server.use(
        http.post(
          `${API_BASE_URL}/api/households/${ids.household}/grocery-lists/:listId/items`,
          () => HttpResponse.json({ status: 409, errorCode: 'GroceryList.Full' }, { status: 409 }),
        ),
      )
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(form('Mejeri'), 'Ost')
      await userEvent.click(within(section('Mejeri')).getByRole('button', { name: 'Lägg till' }))
      expect(await within(section('Mejeri')).findByRole('alert')).toHaveTextContent(
        'Listan är full (max 500 varor).',
      )
      expect(form('Mejeri')).toHaveValue('Ost')
      expect(within(section('Fryst')).queryByRole('alert')).not.toBeInTheDocument()
    })

    it('keeps a separate draft per category and unique input ids', async () => {
      renderList(createFakeHouseholdHub(), withCategories([], ['Frukt & grönt', 'Fryst mat']))
      await screen.findByRole('heading', { name: 'Fryst mat' })
      await userEvent.type(form('Frukt & grönt'), 'Gurka')
      expect(form('Fryst mat')).toHaveValue('')
      await userEvent.type(form('Fryst mat'), 'Glass')
      expect(form('Frukt & grönt')).toHaveValue('Gurka')
      const inputIds = [form('Frukt & grönt').id, form('Fryst mat').id]
      expect(new Set(inputIds).size).toBe(2)
      for (const id of inputIds) expect(id).not.toMatch(/\s|Fryst|Frukt/)
    })

    it('shows the hint above the categories only on an active list that has categories', async () => {
      const hint = 'Lägg till varor inom en kategori · dra ⠿ för att flytta en vara'
      renderList(createFakeHouseholdHub(), withCategories([], ['Mejeri']))
      const text = await screen.findByText(hint)
      expect(text.compareDocumentPosition(section('Mejeri'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows no hint, only the empty-state text, when the list has no categories', async () => {
      renderList()
      await screen.findByRole('heading', { name: 'Utan kategori' })
      expect(screen.queryByText(/Lägg till varor inom en kategori/)).not.toBeInTheDocument()
      expect(screen.getByText(/Börja med att lägga till en kategori ovan/)).toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: /^Lägg till vara i / })).not.toBeInTheDocument()
    })

    it('shows no add forms or hint on a done list', async () => {
      renderList(
        createFakeHouseholdHub(),
        withCategories([inMejeri('Mjölk')], ['Mejeri', 'Fryst'], {
          status: 'Done',
          completedAtUtc: '2026-12-05T12:00:00Z',
          completedByMemberId: ids.anna,
        }),
      )
      await screen.findByRole('heading', { name: 'Mejeri' })
      expect(screen.queryByRole('textbox', { name: /^Lägg till vara i / })).not.toBeInTheDocument()
      expect(screen.queryByText(/Lägg till varor inom en kategori/)).not.toBeInTheDocument()
    })

    it('keeps the forms and hint in place during item and category drags, and the draft', async () => {
      renderList(
        createFakeHouseholdHub(),
        withCategories([inMejeri('Mjölk'), inMejeri('Ost', { position: 1 })], ['Mejeri', 'Fryst']),
      )
      await screen.findByRole('heading', { name: 'Mejeri' })
      await userEvent.type(form('Fryst'), 'Fis')
      const stillThere = () => {
        expect(screen.getByRole('textbox', { name: 'Ny kategori' })).toBeVisible()
        expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
        expect(form('Fryst')).toBeVisible()
        expect(form('Fryst')).toHaveValue('Fis')
        expect(screen.getByText(/Lägg till varor inom en kategori/)).toBeVisible()
      }

      screen.getByRole('button', { name: 'Flytta Mjölk' }).focus()
      await userEvent.keyboard(' ')
      stillThere()
      await userEvent.keyboard('{Escape}')
      stillThere()

      screen.getByRole('button', { name: 'Flytta kategorin Mejeri' }).focus()
      await userEvent.keyboard(' ')
      stillThere()
      await userEvent.keyboard('{Escape}')
      stillThere()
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

    it('Rensa avbockade removes all ticked items', async () => {
      const { store } = renderList()
      await userEvent.click(await screen.findByRole('button', { name: 'Rensa avbockade' }))
      await waitFor(() => expect(ica(store)?.items.map((i) => i.name)).toEqual(['Mjölk']))
      expect(screen.queryByRole('checkbox', { name: 'Bröd' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Rensa avbockade' })).not.toBeInTheDocument()
    })

    it('shows no Rensa avbockade button while nothing is ticked', async () => {
      renderList(createFakeHouseholdHub(), {
        ...groceryListIcaDetail,
        items: [groceryItemMilk],
      })
      await screen.findByRole('checkbox', { name: 'Mjölk' })
      expect(screen.queryByRole('button', { name: 'Rensa avbockade' })).not.toBeInTheDocument()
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
      const { store } = renderList(createFakeHouseholdHub(), icaWithMejeri)
      await userEvent.click(await screen.findByRole('button', { name: 'Klar med handlingen' }))
      const confirm = await screen.findByRole('alertdialog', { name: 'Klar med handlingen?' })
      await userEvent.click(within(confirm).getByRole('button', { name: 'Avbryt' }))
      expect(store.find((l) => l.id === ids.groceryListIca)?.status).toBe('Active')
      expect(screen.getByLabelText('Lägg till vara i Mejeri')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Klar med handlingen' }))
      await userEvent.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Klar' }),
      )
      await waitFor(() =>
        expect(screen.queryByLabelText('Lägg till vara i Mejeri')).not.toBeInTheDocument(),
      )
      expect(store.find((l) => l.id === ids.groceryListIca)?.status).toBe('Done')
      expect(screen.queryByRole('button', { name: 'Klar med handlingen' })).not.toBeInTheDocument()
      expect(screen.getByText(/· 2 varor · Klar av Erik/)).toBeInTheDocument()
    })

    it('turns an open list read-only on a GroceryListUpdated event', async () => {
      const { hub, live } = renderList(createFakeHouseholdHub(), icaWithMejeri)
      await screen.findByLabelText('Lägg till vara i Mejeri')
      await live()
      act(() =>
        hub.emit('GroceryListUpdated', {
          ...groceryListIca,
          status: 'Done',
          completedAtUtc: '2026-12-05T12:00:00Z',
          completedByMemberId: ids.anna,
        }),
      )
      await waitFor(() =>
        expect(screen.queryByLabelText('Lägg till vara i Mejeri')).not.toBeInTheDocument(),
      )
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
      renderList(createFakeHouseholdHub(), { ...doneIca, categories: icaWithMejeri.categories })
      expect(await screen.findByText('lör 5 dec · 2 varor · Klar av Anna')).toBeInTheDocument()
      expect(screen.queryByLabelText('Lägg till vara i Mejeri')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Lägg till' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Jag handlar' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /^Rensa/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Klar med handlingen' })).not.toBeInTheDocument()
      expect(screen.getByRole('checkbox', { name: 'Mjölk' })).toBeDisabled()
      expect(screen.getByRole('checkbox', { name: 'Bröd' })).toBeDisabled()
      // Ticked and unticked items both sit in their category.
      expect(within(toBuy()).getByRole('checkbox', { name: 'Mjölk' })).toBeInTheDocument()
      expect(within(toBuy()).getByRole('checkbox', { name: 'Bröd' })).toBeChecked()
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
  /** ICA with these items, a category for each category name they use, and `extra` ones. */
  const withItems = (
    items: GroceryItemResponse[],
    extra: string[] = [],
  ): GroceryListDetailResponse => ({
    ...groceryListIcaDetail,
    categories: [
      ...new Set([...items.flatMap((i) => (i.category ? [i.category] : [])), ...extra]),
    ].map((name, position) => ({
      id: categoryId(name),
      groceryListId: groceryListIcaDetail.id,
      name,
      position,
    })),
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

  const dairy = () => [
    dnd('Mjölk', 'Mejeri', 0),
    dnd('Ost', 'Mejeri', 1),
    dnd('Yoghurt', 'Mejeri', 2),
  ]

  it('gives every unticked item a handle and ticked items none', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([...dairy(), dnd('Gurka', 'Frukt & grönt', 0), groceryItemBread]),
    )
    await screen.findByRole('heading', { name: 'Mejeri' })
    expect(
      screen.getAllByRole('button', { name: /^Flytta (?!kategorin )/ }).map((b) => b.ariaLabel),
    ).toEqual(['Flytta Mjölk', 'Flytta Ost', 'Flytta Yoghurt', 'Flytta Gurka'])
    expect(handle('Mjölk')).toHaveStyle({ touchAction: 'none' })
    expect(screen.getByRole('checkbox', { name: 'Bröd' })).toBeChecked()
    expect(screen.queryByRole('button', { name: /^Flytta Bröd/ })).not.toBeInTheDocument()
  })

  it('shows handles in Utan kategori too', async () => {
    renderList(createFakeHouseholdHub(), withItems([dnd('Mjölk', null, 0), groceryItemBread]))
    await within(await screen.findByRole('list', { name: 'Utan kategori' })).findByRole(
      'checkbox',
      { name: 'Mjölk' },
    )
    expect(handle('Mjölk')).toBeInTheDocument()
  })

  it('keyboard: moves an item up inside its category, announces and saves the server index', async () => {
    const [mjolk, ost, yoghurt] = dairy()
    const { store } = renderList(
      createFakeHouseholdHub(),
      // A ticked item sits between the unticked ones: it counts in the server group.
      withItems([
        mjolk,
        dnd('Smör', 'Mejeri', 1, { isChecked: true }),
        { ...ost, position: 2 },
        { ...yoghurt, position: 3 },
      ]),
    )
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Mejeri' })
    expect(names('Mejeri')).toEqual(['Mjölk', 'Smör', 'Ost', 'Yoghurt'])
    handle('Yoghurt').focus()
    await userEvent.keyboard(' ')
    expect(announcement()).toContain('Yoghurt vald, plats 3 av 3 i Mejeri')
    expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
    await userEvent.keyboard('{ArrowUp}')
    expect(announcement()).toBe('Yoghurt, plats 2 av 3 i Mejeri')
    // Nothing is saved or reordered until the drop.
    expect(names('Mejeri')).toEqual(['Mjölk', 'Smör', 'Ost', 'Yoghurt'])
    await userEvent.keyboard('{Enter}')
    expect(announcement()).toBe('Yoghurt flyttad, plats 2 av 3 i Mejeri')
    expect(names('Mejeri')).toEqual(['Mjölk', 'Smör', 'Yoghurt', 'Ost'])
    await waitFor(() => expect(handle('Yoghurt')).toHaveFocus())
    expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
    await waitFor(() =>
      expect(requests).toEqual([{ categoryId: categoryId('Mejeri'), position: 2 }]),
    )
    await waitFor(() =>
      expect(
        store[1].items.filter((i) => i.category === 'Mejeri').map((i) => `${i.name}:${i.position}`),
      ).toEqual(expect.arrayContaining(['Mjölk:0', 'Smör:1', 'Yoghurt:2', 'Ost:3'])),
    )
    expect(names('Mejeri')).toEqual(['Mjölk', 'Smör', 'Yoghurt', 'Ost'])
  })

  it('keyboard: moves an item into the neighbouring category and sends its value and index', async () => {
    const { store } = renderList(
      createFakeHouseholdHub(),
      withItems([
        dnd('Gurka', 'Frukt & grönt', 0),
        dnd('Äpple', 'Frukt & grönt', 1),
        dnd('Mjölk', 'Mejeri', 0),
        dnd('Ost', 'Mejeri', 1),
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
      expect(requests).toEqual([{ categoryId: categoryId('Frukt & grönt'), position: 1 }]),
    )
    await waitFor(() => expect(handle('Mjölk')).toHaveFocus())
    await waitFor(() =>
      expect(store[1].items.map((i) => `${i.name}:${i.category}:${i.position}`).sort()).toEqual([
        'Gurka:Frukt & grönt:0',
        'Mjölk:Frukt & grönt:1',
        'Ost:Mejeri:0',
        'Äpple:Frukt & grönt:2',
      ]),
    )
    expect(names('Frukt & grönt')).toEqual(['Gurka', 'Mjölk', 'Äpple'])
  })

  it('keyboard: moving into Utan kategori sends null', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([
        dnd('Mjölk', 'Mejeri', 0),
        dnd('Ost', 'Mejeri', 1),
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

  it('keyboard: moves an item into an empty category and sends its id', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([dnd('Mjölk', 'Mejeri', 0), dnd('Ost', 'Mejeri', 1)], ['Fryst']),
    )
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Fryst' })
    handle('Ost').focus()
    await userEvent.keyboard(' {ArrowDown}')
    expect(announcement()).toBe('Ost, plats 1 av 1 i Fryst')
    await userEvent.keyboard('{Enter}')
    expect(names('Fryst')).toEqual(['Ost'])
    expect(names('Mejeri')).toEqual(['Mjölk'])
    await waitFor(() =>
      expect(requests).toEqual([{ categoryId: categoryId('Fryst'), position: 0 }]),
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
    renderList(createFakeHouseholdHub(), withItems([...dairy(), dnd('Gurka', 'Frukt & grönt', 0)]))
    const requests = moveRequests()
    await screen.findByRole('heading', { name: 'Mejeri' })
    handle('Mjölk').focus()
    await userEvent.keyboard(' {ArrowDown}{ArrowDown}')
    expect(announcement()).toBe('Mjölk, plats 3 av 3 i Mejeri')
    await userEvent.keyboard('{Escape}')
    expect(announcement()).toBe('Flytten avbröts, Mjölk ligger kvar, plats 1 av 3 i Mejeri')
    expect(handle('Mjölk')).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(requests).toEqual([])
    expect(names('Mejeri')).toEqual(['Mjölk', 'Ost', 'Yoghurt'])
  })

  it('a failed move restores the previous order of both categories and shows a toast', async () => {
    renderList(
      createFakeHouseholdHub(),
      withItems([
        dnd('Gurka', 'Frukt & grönt', 0),
        dnd('Mjölk', 'Mejeri', 0),
        dnd('Ost', 'Mejeri', 1),
      ]),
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

  describe('static layout at pick-up', () => {
    const openPlaceholders = () => document.querySelectorAll('[data-drop-placeholder]')
    const categoryHandle = (name: string) =>
      screen.getByRole('button', { name: `Flytta kategorin ${name}` })
    const itemRow = (name: string) => handle(name).closest('li') as HTMLElement
    const categorySection = (name: string) =>
      document.querySelector(`[data-cat-section="${categoryId(name)}"]`) as HTMLElement
    /** The grid wrapper that collapses a category. */
    const categoryWrapper = (name: string) =>
      categorySection(name).closest('div.grid') as HTMLElement
    const pointerDown = (element: HTMLElement) =>
      fireEvent.pointerDown(element, {
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        clientX: 40,
        clientY: 100,
      })
    const collapsed = (row: HTMLElement) =>
      row.classList.contains('grid-rows-[0fr]') || row.classList.contains('border-b-0')
    const twoCategories = () => withItems([...dairy(), dnd('Gurka', 'Frukt & grönt', 0)], ['Fryst'])

    it.each(['pointer', 'keyboard'] as const)(
      'an item pick-up (%s) keeps the row in place, dimmed, with no gap open',
      async (mode) => {
        renderList(createFakeHouseholdHub(), withItems(dairy()))
        await screen.findByRole('list', { name: 'Mejeri' })
        if (mode === 'pointer') {
          pointerDown(handle('Ost'))
        } else {
          handle('Ost').focus()
          await userEvent.keyboard(' ')
        }
        await waitFor(() => expect(itemRow('Ost')).toHaveClass('opacity-40'))
        expect(collapsed(itemRow('Ost'))).toBe(false)
        expect(openPlaceholders()).toHaveLength(0)
        expect(itemRow('Mjölk')).not.toHaveClass('opacity-40')
      },
    )

    it('an item collapses and opens a gap once the target moves, and is back at its own place', async () => {
      renderList(createFakeHouseholdHub(), withItems(dairy()))
      await screen.findByRole('list', { name: 'Mejeri' })
      handle('Ost').focus()
      await userEvent.keyboard(' ')
      await userEvent.keyboard('{ArrowDown}')
      expect(collapsed(itemRow('Ost'))).toBe(true)
      expect(itemRow('Ost')).not.toHaveClass('opacity-40')
      // The landing place is the end of the group: the end gap is open.
      expect(document.querySelectorAll('[data-drop-placeholder="item"]')).toHaveLength(1)
      await userEvent.keyboard('{ArrowUp}')
      expect(collapsed(itemRow('Ost'))).toBe(false)
      expect(itemRow('Ost')).toHaveClass('opacity-40')
      expect(openPlaceholders()).toHaveLength(0)
      await userEvent.keyboard('{ArrowUp}')
      expect(collapsed(itemRow('Ost'))).toBe(true)
      expect(itemRow('Mjölk').querySelectorAll('[data-drop-placeholder="item"]')).toHaveLength(1)
    })

    it('a pointer item drag collapses when the pointer leaves the row, and comes back', async () => {
      renderList(createFakeHouseholdHub(), withItems(dairy()))
      await screen.findByRole('list', { name: 'Mejeri' })
      pointerDown(handle('Ost'))
      await waitFor(() => expect(itemRow('Ost')).toHaveClass('opacity-40'))
      // jsdom has no layout: give the rows their boxes (50px each, stacked).
      ;['Mjölk', 'Ost', 'Yoghurt'].forEach((name, index) => {
        const body = itemRow(name).querySelector('[data-row-body]') as HTMLElement
        body.getBoundingClientRect = () => new DOMRect(0, index * 50, 300, 50)
      })
      const zone = document.querySelector('[data-catzone="Mejeri"]') as HTMLElement
      const original = document.elementFromPoint
      document.elementFromPoint = () => zone
      try {
        // Above the middle of Mjölk: slot 0.
        fireEvent.pointerMove(handle('Ost'), { pointerId: 1, clientX: 40, clientY: 5 })
        await waitFor(() => expect(collapsed(itemRow('Ost'))).toBe(true))
        expect(openPlaceholders()).toHaveLength(1)
        // Between Mjölk and Yoghurt's middles: the item's own slot again.
        fireEvent.pointerMove(handle('Ost'), { pointerId: 1, clientX: 40, clientY: 60 })
        await waitFor(() => expect(itemRow('Ost')).toHaveClass('opacity-40'))
        expect(collapsed(itemRow('Ost'))).toBe(false)
        expect(openPlaceholders()).toHaveLength(0)
      } finally {
        document.elementFromPoint = original
        fireEvent.pointerCancel(handle('Ost'), { pointerId: 1 })
      }
    })

    it.each(['pointer', 'keyboard'] as const)(
      'a category pick-up (%s) keeps the section in place, dimmed, with no gap open',
      async (mode) => {
        renderList(createFakeHouseholdHub(), twoCategories())
        await screen.findByRole('heading', { name: 'Fryst' })
        if (mode === 'pointer') {
          pointerDown(categoryHandle('Frukt & grönt'))
        } else {
          categoryHandle('Frukt & grönt').focus()
          await userEvent.keyboard(' ')
        }
        await waitFor(() => expect(categorySection('Frukt & grönt')).toHaveClass('opacity-40'))
        expect(categoryWrapper('Frukt & grönt')).not.toHaveClass('grid-rows-[0fr]')
        expect(document.querySelector('[data-drop-placeholder="category"]')).toBeNull()
        expect(categorySection('Mejeri')).not.toHaveClass('opacity-40')
      },
    )

    it('a category collapses and opens a gap once its slot moves, and is back at its own slot', async () => {
      renderList(createFakeHouseholdHub(), twoCategories())
      await screen.findByRole('heading', { name: 'Fryst' })
      const gaps = () => document.querySelectorAll('[data-drop-placeholder="category"]')
      categoryHandle('Frukt & grönt').focus()
      await userEvent.keyboard(' ')
      await userEvent.keyboard('{ArrowDown}')
      expect(categoryWrapper('Frukt & grönt')).toHaveClass('grid-rows-[0fr]')
      expect(categorySection('Frukt & grönt')).not.toHaveClass('opacity-40')
      // The slot is the end gap, in front of "Utan kategori".
      expect(gaps()).toHaveLength(1)
      await userEvent.keyboard('{ArrowUp}')
      expect(categoryWrapper('Frukt & grönt')).not.toHaveClass('grid-rows-[0fr]')
      expect(categorySection('Frukt & grönt')).toHaveClass('opacity-40')
      expect(gaps()).toHaveLength(0)
      await userEvent.keyboard('{ArrowUp}')
      expect(categoryWrapper('Frukt & grönt')).toHaveClass('grid-rows-[0fr]')
      expect(gaps()).toHaveLength(1)
      expect(
        categoryWrapper('Mejeri').querySelector('[data-drop-placeholder="category"]'),
      ).not.toBeNull()
    })

    it('the empty-category card of an item drag adds no height while its end gap is closed', async () => {
      renderList(createFakeHouseholdHub(), withItems(dairy(), ['Fryst']))
      await screen.findByRole('heading', { name: 'Fryst' })
      handle('Ost').focus()
      await userEvent.keyboard(' ')
      const card = document
        .querySelector('[data-catzone="Fryst"]')!
        .querySelector('[data-drop-placeholder]') as HTMLElement | null
      expect(card).toBeNull()
      const empty = document.querySelector('[data-catzone="Fryst"] .rounded-\\[20px\\]')!
      expect(empty).toHaveClass('-mb-1')
    })
  })

  describe('categories', () => {
    const orderUrl = /\/grocery-lists\/[^/]+\/categories\/order$/
    /** The bodies of the ReorderGroceryCategories requests sent. */
    const orderRequests = () => {
      const bodies: unknown[] = []
      server.events.on('request:start', ({ request }) => {
        if (request.method === 'PUT' && orderUrl.test(new URL(request.url).pathname))
          void request
            .clone()
            .json()
            .then((body: unknown) => bodies.push(body))
      })
      return bodies
    }
    const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    const categoryHandle = (name: string) =>
      screen.getByRole('button', { name: `Flytta kategorin ${name}` })
    const threeCategories = () =>
      withItems(
        [dnd('Mjölk', 'Mejeri', 0), dnd('Gurka', 'Frukt & grönt', 0), dnd('Tvättmedel', null, 0)],
        ['Fryst'],
      )

    it('gives every real category a handle, but not Utan kategori', async () => {
      renderList(createFakeHouseholdHub(), threeCategories())
      await screen.findByRole('heading', { name: 'Utan kategori' })
      expect(
        screen.getAllByRole('button', { name: /^Flytta kategorin / }).map((b) => b.ariaLabel),
      ).toEqual([
        'Flytta kategorin Mejeri',
        'Flytta kategorin Frukt & grönt',
        'Flytta kategorin Fryst',
      ])
      expect(headings()).toEqual(['Mejeri', 'Frukt & grönt', 'Fryst', 'Utan kategori'])
      expect(categoryHandle('Mejeri')).toHaveStyle({ touchAction: 'none' })
    })

    describe('floating copy', () => {
      const ghost = () => document.querySelector<HTMLElement>('[data-drag-ghost]')
      const rowTexts = (element: HTMLElement) =>
        [...element.querySelectorAll('li')].map((li) => li.textContent)

      it('a pointer drag of a category shows its header and unchecked items, faded downward', async () => {
        renderList(
          createFakeHouseholdHub(),
          withItems([
            dnd('Mjölk', 'Mejeri', 0),
            dnd('Ost', 'Mejeri', 1),
            dnd('Smör', 'Mejeri', 2, { isChecked: true }),
            dnd('Yoghurt', 'Mejeri', 3),
            dnd('Gurka', 'Frukt & grönt', 0),
          ]),
        )
        await screen.findByRole('heading', { name: 'Frukt & grönt' })
        expect(ghost()).toBeNull()
        fireEvent.pointerDown(categoryHandle('Mejeri'), {
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          clientX: 40,
          clientY: 100,
        })
        const element = await waitFor(() => {
          const found = ghost()
          expect(found).not.toBeNull()
          return found as HTMLElement
        })
        expect(element).toHaveAttribute('aria-hidden', 'true')
        expect(element).toHaveClass('pointer-events-none')
        // The top-right corner hangs from the pointer: the left edge is the pointer minus the
        // copy's width, at least 8px inside the viewport.
        // (jsdom rewrites calc(40px - 100%) as -100% + 40px.)
        expect(element.style.transform).toMatch(
          /^translate\(max\(8px, (?=.*\b40px)(?=.*100%).*\), 100px\)$/,
        )
        expect(element.style.transition).toBe('')
        expect(element.style.maskImage).toBe('')
        expect(element).toHaveTextContent('Mejeri')
        expect(rowTexts(element)).toEqual(['Mjölk', 'Ost', 'Yoghurt'])
        const inner = element.firstElementChild as HTMLElement
        expect(inner).toHaveClass('origin-top-right', 'motion-reduce:animate-none')
        // Centred on the top-right corner: opaque through the 48px header, gone 260px away.
        const fade =
          /^radial-gradient\(.*(right top|top right|100% 0).*black 48px, transparent 260px\)$/
        expect(inner.style.maskImage).toMatch(fade)
        expect(inner.style.getPropertyValue('-webkit-mask-image')).toMatch(fade)
        fireEvent.pointerMove(categoryHandle('Mejeri'), { pointerId: 1, clientX: 200, clientY: 30 })
        expect(element.style.transform).toMatch(
          /^translate\(max\(8px, (?=.*\b200px)(?=.*100%).*\), 30px\)$/,
        )
      })

      it('shows only the first 5 items, and just the header for an empty category', async () => {
        const many = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => dnd(n, 'Mejeri', i))
        renderList(createFakeHouseholdHub(), withItems(many, ['Fryst']))
        await screen.findByRole('heading', { name: 'Fryst' })
        fireEvent.pointerDown(categoryHandle('Mejeri'), { pointerId: 1, clientX: 1, clientY: 1 })
        await waitFor(() => expect(ghost()).not.toBeNull())
        expect(rowTexts(ghost()!)).toEqual(['A', 'B', 'C', 'D', 'E'])
        fireEvent.pointerCancel(categoryHandle('Mejeri'), { pointerId: 1 })
        await waitFor(() => expect(ghost()).toBeNull())
        fireEvent.pointerDown(categoryHandle('Fryst'), { pointerId: 1, clientX: 1, clientY: 1 })
        await waitFor(() => expect(ghost()).not.toBeNull())
        expect(ghost()).toHaveTextContent('Fryst')
        expect(rowTexts(ghost()!)).toEqual([])
        expect((ghost()!.firstElementChild as HTMLElement).style.maskImage).toMatch(
          /black 48px, transparent 260px\)$/,
        )
      })

      it('an item drag keeps the single row, with the target label and no fade', async () => {
        renderList(createFakeHouseholdHub(), withItems(dairy()))
        await screen.findByRole('list', { name: 'Mejeri' })
        fireEvent.pointerDown(handle('Mjölk'), { pointerId: 1, clientX: 5, clientY: 5 })
        await waitFor(() => expect(ghost()).not.toBeNull())
        const element = ghost()!
        expect(element).toHaveTextContent('Mjölk')
        expect(element).toHaveTextContent('→ Mejeri')
        expect(rowTexts(element)).toEqual([])
        expect(element.querySelectorAll('li')).toHaveLength(0)
        expect(element.style.maskImage).toBe('')
        expect(element.style.transform).toMatch(
          /^translate\(max\(8px, (?=.*\b5px)(?=.*100%).*\), 5px\)$/,
        )
        const inner = element.firstElementChild as HTMLElement
        expect(inner).toHaveClass('origin-top-right')
        expect(inner.style.maskImage).toBe('')
        expect(inner.style.getPropertyValue('-webkit-mask-image')).toBe('')
      })

      it('a keyboard drag of a category has no floating copy', async () => {
        renderList(createFakeHouseholdHub(), threeCategories())
        await screen.findByRole('heading', { name: 'Fryst' })
        categoryHandle('Mejeri').focus()
        await userEvent.keyboard(' ')
        expect(announcement()).toContain('Kategorin Mejeri vald')
        expect(ghost()).toBeNull()
      })
    })

    it('keyboard: moves a category up, announces, and sends all ids in the new order', async () => {
      const { store } = renderList(createFakeHouseholdHub(), threeCategories())
      const requests = orderRequests()
      await screen.findByRole('heading', { name: 'Fryst' })
      categoryHandle('Fryst').focus()
      await userEvent.keyboard(' ')
      expect(announcement()).toContain('Kategorin Fryst vald, plats 3 av 3')
      // The add forms stay put during a category drag.
      expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
      await userEvent.keyboard('{ArrowUp}{ArrowUp}')
      expect(announcement()).toBe('Fryst, plats 1 av 3')
      // The top stops, and nothing moves until the drop.
      await userEvent.keyboard('{ArrowUp}')
      expect(announcement()).toBe('Fryst, plats 1 av 3')
      expect(headings()).toEqual(['Mejeri', 'Frukt & grönt', 'Fryst', 'Utan kategori'])
      await userEvent.keyboard('{ArrowDown}')
      expect(announcement()).toBe('Fryst, plats 2 av 3')
      await userEvent.keyboard('{Enter}')
      expect(announcement()).toBe('Kategorin Fryst flyttad, plats 2 av 3')
      expect(headings()).toEqual(['Mejeri', 'Fryst', 'Frukt & grönt', 'Utan kategori'])
      await waitFor(() => expect(categoryHandle('Fryst')).toHaveFocus())
      expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
      await waitFor(() =>
        expect(requests).toEqual([
          { categoryIds: [categoryId('Mejeri'), categoryId('Fryst'), categoryId('Frukt & grönt')] },
        ]),
      )
      await waitFor(() =>
        expect(store[1].categories.map((c) => `${c.name}:${c.position}`)).toEqual([
          'Mejeri:0',
          'Fryst:1',
          'Frukt & grönt:2',
        ]),
      )
      expect(headings()).toEqual(['Mejeri', 'Fryst', 'Frukt & grönt', 'Utan kategori'])
    })

    it('keyboard: moves a category down to the end, before Utan kategori', async () => {
      renderList(createFakeHouseholdHub(), threeCategories())
      const requests = orderRequests()
      await screen.findByRole('heading', { name: 'Fryst' })
      categoryHandle('Mejeri').focus()
      await userEvent.keyboard('{Enter}{ArrowDown}{ArrowDown}{ArrowDown}')
      expect(announcement()).toBe('Mejeri, plats 3 av 3')
      await userEvent.keyboard('{Enter}')
      expect(headings()).toEqual(['Frukt & grönt', 'Fryst', 'Mejeri', 'Utan kategori'])
      await waitFor(() =>
        expect(requests).toEqual([
          { categoryIds: [categoryId('Frukt & grönt'), categoryId('Fryst'), categoryId('Mejeri')] },
        ]),
      )
    })

    it('keyboard: dropping a category in its own place sends nothing', async () => {
      renderList(createFakeHouseholdHub(), threeCategories())
      const requests = orderRequests()
      await screen.findByRole('heading', { name: 'Fryst' })
      categoryHandle('Frukt & grönt').focus()
      await userEvent.keyboard(' {ArrowUp}{ArrowDown}{Enter}')
      expect(announcement()).toBe('Kategorin Frukt & grönt ligger kvar, plats 2 av 3')
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(requests).toEqual([])
      expect(headings()).toEqual(['Mejeri', 'Frukt & grönt', 'Fryst', 'Utan kategori'])
    })

    it('keyboard: Escape cancels and focus goes back to the handle', async () => {
      renderList(createFakeHouseholdHub(), threeCategories())
      const requests = orderRequests()
      await screen.findByRole('heading', { name: 'Fryst' })
      categoryHandle('Fryst').focus()
      await userEvent.keyboard(' {ArrowUp}')
      await userEvent.keyboard('{Escape}')
      expect(announcement()).toBe('Flytten avbröts, kategorin Fryst ligger kvar, plats 3 av 3')
      expect(categoryHandle('Fryst')).toHaveFocus()
      expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(requests).toEqual([])
      expect(headings()).toEqual(['Mejeri', 'Frukt & grönt', 'Fryst', 'Utan kategori'])
    })

    it('keyboard: losing focus cancels the drag', async () => {
      renderList(createFakeHouseholdHub(), threeCategories())
      const requests = orderRequests()
      await screen.findByRole('heading', { name: 'Fryst' })
      categoryHandle('Fryst').focus()
      await userEvent.keyboard(' {ArrowUp}')
      await userEvent.tab()
      expect(screen.getByRole('textbox', { name: 'Lägg till vara i Mejeri' })).toBeVisible()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(requests).toEqual([])
      expect(headings()).toEqual(['Mejeri', 'Frukt & grönt', 'Fryst', 'Utan kategori'])
    })

    it('does not tick or open an item right after a category drop', async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-05T10:00:00Z') })
      try {
        renderList(createFakeHouseholdHub(), threeCategories())
        await screen.findByRole('heading', { name: 'Fryst' })
        categoryHandle('Mejeri').focus()
        await userEvent.keyboard(' {ArrowDown}{Enter}')
        vi.setSystemTime(new Date('2026-12-05T10:00:00.200Z'))
        await userEvent.click(screen.getByRole('checkbox', { name: 'Mjölk' }))
        expect(screen.getByRole('checkbox', { name: 'Mjölk' })).not.toBeChecked()
      } finally {
        vi.useRealTimers()
      }
    })

    it('a failed reorder shows a toast and puts the server order back', async () => {
      renderList(createFakeHouseholdHub(), threeCategories())
      server.use(
        http.put(orderUrl, async () => {
          await delay(100)
          return HttpResponse.json({ status: 500 }, { status: 500 })
        }),
      )
      await screen.findByRole('heading', { name: 'Fryst' })
      categoryHandle('Fryst').focus()
      await userEvent.keyboard(' {ArrowUp}{Enter}')
      // The new order shows first ...
      await waitFor(() =>
        expect(headings()).toEqual(['Mejeri', 'Fryst', 'Frukt & grönt', 'Utan kategori']),
      )
      // ... then the failure shows the toast and the list is fetched again.
      expect(await screen.findByText('Kunde inte flytta kategorin.')).toBeInTheDocument()
      await waitFor(() =>
        expect(headings()).toEqual(['Mejeri', 'Frukt & grönt', 'Fryst', 'Utan kategori']),
      )
    })

    it('shows no category handles on a done list', async () => {
      renderList(createFakeHouseholdHub(), {
        ...threeCategories(),
        status: 'Done',
        completedAtUtc: '2026-12-05T12:00:00Z',
        completedByMemberId: ids.anna,
      })
      await screen.findByRole('heading', { name: 'Fryst' })
      expect(screen.queryByRole('button', { name: /^Flytta / })).not.toBeInTheDocument()
    })
  })

  describe('Använd som ny lista', () => {
    const doneIca: GroceryListDetailResponse = {
      ...groceryListIcaDetail,
      status: 'Done',
      completedAtUtc: '2026-12-05T12:00:00Z',
      completedByMemberId: ids.anna,
    }
    const useAsNew = () => screen.queryByRole('button', { name: 'Använd som ny lista' })

    it('is not shown on an active list', async () => {
      renderList()
      await screen.findByRole('heading', { level: 1, name: 'ICA' })
      expect(useAsNew()).not.toBeInTheDocument()
    })

    it('copies a done list into a new one with the same name and opens it', async () => {
      const { store } = renderList(createFakeHouseholdHub(), doneIca)
      const bodies: unknown[] = []
      server.events.on('request:start', async ({ request }) => {
        if (request.method === 'POST') bodies.push(await request.clone().json())
      })
      try {
        await userEvent.click(await screen.findByRole('button', { name: 'Använd som ny lista' }))
        await waitFor(() => expect(store).toHaveLength(3))
        expect(bodies).toEqual([{ name: 'ICA', copyFromListId: ids.groceryListIca }])
        const created = store.find((l) => l.id !== ids.groceryListIca && l.name === 'ICA')!
        expect(created.status).toBe('Active')
        expect(created.items.map((i) => [i.name, i.isChecked])).toEqual([
          ['Mjölk', false],
          ['Bröd', false],
        ])
        await waitFor(() =>
          expect(screen.getByRole('heading', { level: 1, name: 'ICA' })).toBeInTheDocument(),
        )
        // On the new, active list: no copy button any more, but the shopper button.
        await waitFor(() => expect(useAsNew()).not.toBeInTheDocument())
        expect(screen.getByRole('button', { name: 'Jag handlar' })).toBeInTheDocument()
      } finally {
        server.events.removeAllListeners()
      }
    })

    it('shows a toast and stays on the page when it fails', async () => {
      renderList(createFakeHouseholdHub(), doneIca)
      server.use(
        http.post(`${API_BASE_URL}/api/households/${ids.household}/grocery-lists`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      await userEvent.click(await screen.findByRole('button', { name: 'Använd som ny lista' }))
      expect(await screen.findByText('Kunde inte skapa en ny lista.')).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1, name: 'ICA' })).toBeInTheDocument()
      expect(useAsNew()).toBeInTheDocument()
    })
  })
})
