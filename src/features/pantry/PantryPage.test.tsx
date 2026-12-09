import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { appRoutes } from '@/app/router'
import type { PantryItemResponse } from '@/shared/api/types'
import { createFakeHouseholdHub, type FakeHouseholdHub } from '@/test/fakeHouseholdHub'
import {
  ids,
  pantryMilk,
  pantryPasta,
  pantryPeas,
  pantrySalt,
  pantryYogurt,
} from '@/test/msw/fixtures'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { mockPantryData, pantryBase } from '@/test/msw/pantryHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { pantryKeys } from './api/pantryKeys'

const route = `/hushall/${ids.household}/skafferi`
const initial = [pantryMilk, pantryPeas, pantryPasta, pantrySalt, pantryYogurt]
const conflict = () =>
  HttpResponse.json({ status: 409, errorCode: 'PantryItem.ChangedConcurrently' }, { status: 409 })
const conflictMessage = 'Någon annan ändrade varan samtidigt. Försök igen.'

function renderPantry(items: PantryItemResponse[] = initial, hub = createFakeHouseholdHub()) {
  mockHouseholdData()
  const store = mockPantryData(items)
  const queryClient = createQueryClient({ queryRetry: 0 })
  renderWithProviders(null, { routes: appRoutes, route, hub: () => hub, queryClient })
  /** Joined, and the catch-up refetch that follows joining has landed. */
  const live = () =>
    waitFor(() => {
      expect(hub.joined).toEqual([ids.household])
      expect(queryClient.isFetching()).toBe(0)
    })
  const cached = () =>
    queryClient.getQueryData<PantryItemResponse[]>(pantryKeys.list(ids.household))
  return { hub, store, queryClient, live, cached }
}

const list = () => screen.findByRole('list', { name: 'Varor' })
const row = async (name: string) =>
  within(await list())
    .getByText(name)
    .closest('li') as HTMLElement
const names = async () =>
  within(await list())
    .getAllByRole('listitem')
    .map((li) => within(li).getAllByRole('button')[0].textContent?.split(/\d/)[0])

describe('PantryPage', () => {
  beforeEach(() => localStorage.clear())

  it('shows the items with quantity, unit and badges', async () => {
    renderPantry()
    const milk = await row('Mjölk')
    expect(within(milk).getByText('2 l')).toBeInTheDocument()
    expect(within(milk).getByText('Snart utgånget')).toBeInTheDocument()
    expect(within(milk).queryByText('Lite kvar')).toBeNull()
    expect(within(await row('Ärtor')).getByText('Lite kvar')).toBeInTheDocument()
    expect(within(await row('Yoghurt')).getByText('Utgånget')).toBeInTheDocument()
    expect(within(await row('Pasta')).queryByText(/utgånget|kvar/i)).toBeNull()
  })

  it('filters on storage place; items without one only show under Alla', async () => {
    renderPantry()
    await list()
    expect(screen.getByRole('tab', { name: 'Alla' })).toHaveAttribute('aria-selected', 'true')
    expect(await names()).toHaveLength(5)

    await userEvent.click(screen.getByRole('tab', { name: 'Kyl' }))
    expect(within(await list()).getAllByRole('listitem')).toHaveLength(2)
    expect(await row('Mjölk')).toBeInTheDocument()
    expect(await row('Yoghurt')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Frys' }))
    expect(within(await list()).getAllByRole('listitem')).toHaveLength(1)
    expect(await row('Ärtor')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: 'Skåp' }))
    expect(within(await list()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(await list()).queryByText('Salt')).toBeNull()

    await userEvent.click(screen.getByRole('tab', { name: 'Alla' }))
    expect(within(await list()).getByText('Salt')).toBeInTheDocument()
  })

  it('says when a tab is empty', async () => {
    renderPantry([pantrySalt])
    await userEvent.click(await screen.findByRole('tab', { name: 'Frys' }))
    expect(screen.getByText('Inget här än.')).toBeInTheDocument()
  })

  it('loads every page of items, 100 at a time', async () => {
    const many = Array.from({ length: 230 }, (_, i) => ({
      ...pantryPasta,
      id: `cccccccc-cccc-4ccc-8ccc-${String(i).padStart(12, '0')}`,
      name: `Vara ${String(i).padStart(3, '0')}`,
    }))
    const requested: string[] = []
    const record = ({ request }: { request: Request }) => {
      const { pathname, search } = new URL(request.url)
      if (pathname.endsWith('/pantry-items')) requested.push(search)
    }
    server.events.on('request:start', record)
    try {
      renderPantry(many)
      await waitFor(async () =>
        expect(within(await list()).getAllByRole('listitem')).toHaveLength(230),
      )
    } finally {
      server.events.removeListener('request:start', record)
    }
    // Home's card is not mounted here, so these are the pantry page's own requests.
    expect(requested).toEqual([
      '?page=1&pageSize=100',
      '?page=2&pageSize=100',
      '?page=3&pageSize=100',
    ])
  })

  it('shows an error with retry when loading fails', async () => {
    mockHouseholdData()
    server.use(http.get(pantryBase, () => HttpResponse.json({ status: 500 }, { status: 500 })))
    renderWithProviders(null, { routes: appRoutes, route })
    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    mockPantryData([pantrySalt])
    await userEvent.click(screen.getByRole('button', { name: 'Försök igen' }))
    expect(await row('Salt')).toBeInTheDocument()
  })

  describe('adjusting', () => {
    it('adds one at once and posts +1', async () => {
      const { store } = renderPantry()
      const bodies: unknown[] = []
      server.use(
        http.post(`${pantryBase}/:itemId/adjustments`, async ({ request, params }) => {
          bodies.push(await request.clone().json())
          await delay(50)
          const item = store.find((i) => i.id === params.itemId)!
          item.quantity += 1
          return HttpResponse.json(item)
        }),
      )
      const milk = await row('Mjölk')
      await userEvent.click(within(milk).getByRole('button', { name: 'Öka Mjölk' }))
      expect(within(milk).getByText('3 l')).toBeInTheDocument()
      await waitFor(() => expect(bodies).toEqual([{ delta: 1 }]))
      await waitFor(() => expect(within(milk).getByText('3 l')).toBeInTheDocument())
    })

    it('takes one away and posts -1', async () => {
      const { store } = renderPantry()
      const milk = await row('Mjölk')
      await userEvent.click(within(milk).getByRole('button', { name: 'Minska Mjölk' }))
      expect(within(milk).getByText('1 l')).toBeInTheDocument()
      await waitFor(() => expect(store.find((i) => i.id === ids.pantryMilk)?.quantity).toBe(1))
    })

    it('disables minus at 0', async () => {
      renderPantry()
      expect(
        within(await row('Yoghurt')).getByRole('button', { name: 'Minska Yoghurt' }),
      ).toBeDisabled()
      expect(within(await row('Mjölk')).getByRole('button', { name: 'Minska Mjölk' })).toBeEnabled()
    })

    it('refetches the item and retries the same delta once on a 409', async () => {
      const { store, live } = renderPantry()
      const posts: unknown[] = []
      let itemGets = 0
      server.use(
        http.post(`${pantryBase}/:itemId/adjustments`, async ({ request, params }) => {
          posts.push(await request.clone().json())
          if (posts.length === 1) {
            // Someone else added one in between.
            store.find((i) => i.id === params.itemId)!.quantity = 3
            return conflict()
          }
          const item = store.find((i) => i.id === params.itemId)!
          item.quantity += 1
          return HttpResponse.json(item)
        }),
        http.get(`${pantryBase}/:itemId`, ({ params }) => {
          itemGets += 1
          return HttpResponse.json(store.find((i) => i.id === params.itemId))
        }),
      )
      await live()
      const milk = await row('Mjölk')
      await userEvent.click(within(milk).getByRole('button', { name: 'Öka Mjölk' }))
      await waitFor(() => expect(within(milk).getByText('4 l')).toBeInTheDocument())
      expect(posts).toEqual([{ delta: 1 }, { delta: 1 }])
      expect(itemGets).toBe(1)
      expect(screen.queryByText(conflictMessage)).toBeNull()
    })

    it('shows the server value and a toast when the retry fails too', async () => {
      const { store, live, cached } = renderPantry()
      let posts = 0
      server.use(
        http.post(`${pantryBase}/:itemId/adjustments`, ({ params }) => {
          posts += 1
          store.find((i) => i.id === params.itemId)!.quantity = 7
          return conflict()
        }),
      )
      await live()
      const milk = await row('Mjölk')
      await userEvent.click(within(milk).getByRole('button', { name: 'Öka Mjölk' }))
      expect(await screen.findByText(conflictMessage)).toBeInTheDocument()
      expect(posts).toBe(2)
      await waitFor(() => expect(within(milk).getByText('7 l')).toBeInTheDocument())
      expect(cached()?.find((i) => i.id === ids.pantryMilk)?.quantity).toBe(7)
    })

    it('puts the previous quantity back on other failures', async () => {
      const { live } = renderPantry()
      server.use(
        http.post(`${pantryBase}/:itemId/adjustments`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      await live()
      const milk = await row('Mjölk')
      await userEvent.click(within(milk).getByRole('button', { name: 'Minska Mjölk' }))
      expect(await screen.findByText('Något gick fel. Försök igen.')).toBeInTheDocument()
      await waitFor(() => expect(within(milk).getByText('2 l')).toBeInTheDocument())
    })

    it('sends quick taps one after the other', async () => {
      const { store, live } = renderPantry()
      let running = 0
      let overlapped = false
      server.use(
        http.post(`${pantryBase}/:itemId/adjustments`, async ({ params }) => {
          running += 1
          overlapped ||= running > 1
          await delay(30)
          running -= 1
          const item = store.find((i) => i.id === params.itemId)!
          item.quantity += 1
          return HttpResponse.json(item)
        }),
      )
      await live()
      const milk = await row('Mjölk')
      const plus = within(milk).getByRole('button', { name: 'Öka Mjölk' })
      await userEvent.click(plus)
      await userEvent.click(plus)
      await userEvent.click(plus)
      expect(within(milk).getByText('5 l')).toBeInTheDocument()
      await waitFor(() => expect(store.find((i) => i.id === ids.pantryMilk)?.quantity).toBe(5))
      await waitFor(() => expect(within(milk).getByText('5 l')).toBeInTheDocument())
      expect(overlapped).toBe(false)
    })
  })

  describe('add and edit sheet', () => {
    it('creates an item with POST', async () => {
      const { store, live } = renderPantry([pantrySalt])
      await live()
      await userEvent.click(await screen.findByRole('button', { name: 'Lägg till vara' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny vara' })
      await userEvent.type(within(sheet).getByLabelText('Namn'), 'Ris')
      await userEvent.type(within(sheet).getByLabelText('Antal'), '2,5')
      await userEvent.type(within(sheet).getByLabelText('Enhet'), 'kg')
      await userEvent.click(within(sheet).getByRole('combobox', { name: 'Förvaringsplats' }))
      await userEvent.click(await screen.findByRole('option', { name: 'Skåp' }))
      await userEvent.type(within(sheet).getByLabelText('Bäst före'), '2027-01-31')
      await userEvent.type(within(sheet).getByLabelText('Lite kvar vid'), '1')
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))

      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ny vara' })).toBeNull())
      expect(store.find((i) => i.name === 'Ris')).toMatchObject({
        quantity: 2.5,
        unit: 'kg',
        storagePlace: 'Cupboard',
        frozenOn: null,
        bestBefore: '2027-01-31',
        lowStockThreshold: 1,
      })
      const ris = await row('Ris')
      expect(within(ris).getByText('2,5 kg')).toBeInTheDocument()
    })

    it('requires a name and a quantity', async () => {
      const { store, live } = renderPantry([])
      await live()
      await userEvent.click(await screen.findByRole('button', { name: 'Lägg till vara' }))
      const sheet = await screen.findByRole('dialog', { name: 'Ny vara' })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))
      expect(await within(sheet).findByText('Ange ett namn')).toBeInTheDocument()
      expect(within(sheet).getByText('Ange antal')).toBeInTheDocument()
      expect(store).toHaveLength(0)
    })

    it('edits an item with PUT and sends cleared optional fields as null', async () => {
      const { store, live } = renderPantry()
      await live()
      await userEvent.click((await row('Mjölk')).querySelector('button') as HTMLElement)
      const sheet = await screen.findByRole('dialog', { name: 'Ändra vara' })
      expect(within(sheet).getByLabelText('Namn')).toHaveValue('Mjölk')
      expect(within(sheet).getByLabelText('Bäst före')).toHaveValue('2026-12-07')
      await userEvent.clear(within(sheet).getByLabelText('Namn'))
      await userEvent.type(within(sheet).getByLabelText('Namn'), 'Havremjölk')
      await userEvent.clear(within(sheet).getByLabelText('Bäst före'))
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))

      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).toBeNull())
      expect(store.find((i) => i.id === ids.pantryMilk)).toMatchObject({
        name: 'Havremjölk',
        quantity: 2,
        unit: 'l',
        storagePlace: 'Fridge',
        bestBefore: null,
      })
      expect(await row('Havremjölk')).toBeInTheDocument()
    })

    it('deletes after a confirmation', async () => {
      const { store, live } = renderPantry()
      await live()
      await userEvent.click((await row('Salt')).querySelector('button') as HTMLElement)
      const sheet = await screen.findByRole('dialog', { name: 'Ändra vara' })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Ta bort vara' }))
      const confirm = await screen.findByRole('alertdialog', { name: 'Ta bort vara?' })
      expect(store.some((i) => i.id === ids.pantrySalt)).toBe(true)
      await userEvent.click(within(confirm).getByRole('button', { name: 'Ta bort' }))

      await waitFor(() => expect(store.some((i) => i.id === ids.pantrySalt)).toBe(false))
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).toBeNull())
      expect(within(await list()).queryByText('Salt')).toBeNull()
    })

    it('does not delete when the confirmation is cancelled', async () => {
      const { store, live } = renderPantry()
      await live()
      await userEvent.click((await row('Salt')).querySelector('button') as HTMLElement)
      const sheet = await screen.findByRole('dialog', { name: 'Ändra vara' })
      await userEvent.click(within(sheet).getByRole('button', { name: 'Ta bort vara' }))
      await userEvent.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Avbryt' }),
      )
      expect(store.some((i) => i.id === ids.pantrySalt)).toBe(true)
      expect(screen.getByRole('dialog', { name: 'Ändra vara' })).toBeInTheDocument()
    })

    it.each([
      ['PUT', 'Spara'],
      ['DELETE', 'Ta bort vara'],
    ])(
      'keeps the sheet open and refetches the item on a 409 from %s',
      async (method, buttonName) => {
        const { store, live, cached } = renderPantry()
        await live()
        server.use(
          http[method === 'PUT' ? 'put' : 'delete'](`${pantryBase}/:itemId`, ({ params }) => {
            // The other person's change lands first.
            store.find((i) => i.id === params.itemId)!.quantity = 9
            return conflict()
          }),
        )
        await userEvent.click((await row('Mjölk')).querySelector('button') as HTMLElement)
        const sheet = await screen.findByRole('dialog', { name: 'Ändra vara' })
        await userEvent.click(within(sheet).getByRole('button', { name: buttonName }))
        if (method === 'DELETE')
          await userEvent.click(
            within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ta bort' }),
          )

        expect(await screen.findByText(conflictMessage)).toBeInTheDocument()
        await waitFor(() =>
          expect(cached()?.find((i) => i.id === ids.pantryMilk)?.quantity).toBe(9),
        )
        expect(screen.getByRole('dialog', { name: 'Ändra vara' })).toBeInTheDocument()
      },
    )

    it('closes the sheet and reloads the list on a 404', async () => {
      const { store, live } = renderPantry()
      await live()
      await userEvent.click((await row('Salt')).querySelector('button') as HTMLElement)
      const sheet = await screen.findByRole('dialog', { name: 'Ändra vara' })
      // Deleted elsewhere while the sheet was open.
      store.splice(
        store.findIndex((i) => i.id === ids.pantrySalt),
        1,
      )
      await userEvent.click(within(sheet).getByRole('button', { name: 'Spara' }))

      expect(await screen.findByText('Varan hittades inte.')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ändra vara' })).toBeNull())
      await waitFor(() =>
        expect(within(screen.getByRole('list', { name: 'Varor' })).queryByText('Salt')).toBeNull(),
      )
    })
  })

  describe('realtime', () => {
    const eggs: PantryItemResponse = {
      ...pantryPasta,
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc01',
      name: 'Ägg',
      quantity: 12,
      unit: 'st',
      storagePlace: 'Fridge',
    }
    const live = async (hub: FakeHouseholdHub, items = initial) => {
      const view = renderPantry(items, hub)
      await view.live()
      await list()
      return view
    }

    it('adds a created item', async () => {
      const hub = createFakeHouseholdHub()
      await live(hub)
      act(() => hub.emit('PantryItemCreated', eggs))
      expect(within(await row('Ägg')).getByText('12 st')).toBeInTheDocument()
      // Under the right tab, too.
      await userEvent.click(screen.getByRole('tab', { name: 'Frys' }))
      expect(within(await list()).queryByText('Ägg')).toBeNull()
      await userEvent.click(screen.getByRole('tab', { name: 'Kyl' }))
      expect(within(await list()).getByText('Ägg')).toBeInTheDocument()
    })

    it('updates an item', async () => {
      const hub = createFakeHouseholdHub()
      await live(hub)
      act(() =>
        hub.emit('PantryItemUpdated', {
          ...pantryPasta,
          quantity: 1,
          isLowStock: true,
          updatedAtUtc: '2026-12-05T09:00:00Z',
        }),
      )
      const pasta = await row('Pasta')
      expect(within(pasta).getByText('1 st')).toBeInTheDocument()
      expect(within(pasta).getByText('Lite kvar')).toBeInTheDocument()
    })

    it('removes a deleted item', async () => {
      const hub = createFakeHouseholdHub()
      await live(hub)
      act(() =>
        hub.emit('PantryItemDeleted', { householdId: ids.household, pantryItemId: pantryPasta.id }),
      )
      expect(within(await list()).queryByText('Pasta')).toBeNull()
      expect(within(await list()).getByText('Mjölk')).toBeInTheDocument()
    })

    it('ignores events for another household', async () => {
      const hub = createFakeHouseholdHub()
      const { cached } = await live(hub)
      const before = cached()
      act(() => hub.emit('PantryItemCreated', { ...eggs, householdId: 'other' }))
      act(() =>
        hub.emit('PantryItemUpdated', { ...pantryPasta, quantity: 99, householdId: 'other' }),
      )
      act(() =>
        hub.emit('PantryItemDeleted', { householdId: 'other', pantryItemId: pantryPasta.id }),
      )
      expect(cached()).toBe(before)
    })

    it('ignores events for an item with a change pending on this device', async () => {
      const hub = createFakeHouseholdHub()
      const { store, cached } = await live(hub)
      server.use(
        http.post(`${pantryBase}/:itemId/adjustments`, async ({ params }) => {
          await delay(150)
          const item = store.find((i) => i.id === params.itemId)!
          item.quantity += 1
          return HttpResponse.json(item)
        }),
      )
      const milk = await row('Mjölk')
      await userEvent.click(within(milk).getByRole('button', { name: 'Öka Mjölk' }))
      expect(within(milk).getByText('3 l')).toBeInTheDocument()
      // The older state of someone else's change must not make the quantity jump back.
      act(() =>
        hub.emit('PantryItemUpdated', {
          ...pantryMilk,
          quantity: 2,
          updatedAtUtc: '2026-12-05T09:00:00Z',
        }),
      )
      act(() =>
        hub.emit('PantryItemDeleted', { householdId: ids.household, pantryItemId: pantryMilk.id }),
      )
      expect(cached()?.find((i) => i.id === ids.pantryMilk)?.quantity).toBe(3)
      await waitFor(() => expect(within(milk).getByText('3 l')).toBeInTheDocument())
    })

    it('invalidates the needs-attention query on every pantry event', async () => {
      const hub = createFakeHouseholdHub()
      const { queryClient } = await live(hub)
      const key = pantryKeys.needsAttention(ids.household)
      const fresh = () => {
        queryClient.setQueryData(key, { items: [], totalCount: 0 })
        expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false)
      }
      for (const emit of [
        () => hub.emit('PantryItemCreated', eggs),
        () => hub.emit('PantryItemUpdated', { ...eggs, quantity: 3 }),
        () => hub.emit('PantryItemDeleted', { householdId: ids.household, pantryItemId: eggs.id }),
      ]) {
        fresh()
        act(emit)
        expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
      }
    })

    it('refetches the list and the needs-attention query after a reconnect', async () => {
      const hub = createFakeHouseholdHub()
      const { queryClient, store } = await live(hub)
      queryClient.setQueryData(pantryKeys.needsAttention(ids.household), {
        items: [],
        totalCount: 0,
      })
      store.push({ ...eggs })
      act(() => hub.simulateReconnecting())
      expect(await screen.findByText('Återansluter…')).toBeInTheDocument()
      act(() => hub.simulateReconnected())
      expect(await screen.findByText('Ägg')).toBeInTheDocument()
      expect(screen.queryByText('Återansluter…')).toBeNull()
    })
  })
})
