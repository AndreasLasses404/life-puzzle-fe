import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse, delay } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import type {
  GroceryListDetailResponse,
  GroceryListResponse,
  PantryItemResponse,
} from '@/shared/api/types'
import { createFakeHouseholdHub, type FakeHouseholdHub } from '@/test/fakeHouseholdHub'
import {
  API_BASE_URL,
  groceryItemBread,
  groceryItemMilk,
  groceryListIca,
  groceryListIcaDetail,
  groceryListSystemet,
  ids,
  pantryMilk,
  pantryPasta,
} from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { groceryListKeys } from '@/features/grocery-lists/api/groceryListKeys'
import { useUpdateGroceryItem } from '@/features/grocery-lists/api/useGroceryItemMutations'
import { useGroceryList } from '@/features/grocery-lists/api/useGroceryLists'
import { pantryKeys } from '@/features/pantry/api/pantryKeys'
import { useHouseholdRealtime } from './useHouseholdRealtime'

const base = `${API_BASE_URL}/api/households/${ids.household}/grocery-lists`
const listsKey = groceryListKeys.lists(ids.household)
const detailKey = groceryListKeys.detail(ids.household, ids.groceryListIca)

function Probe() {
  return <p>{`status:${useHouseholdRealtime(ids.household)}`}</p>
}

function setup({ hub = createFakeHouseholdHub() }: { hub?: FakeHouseholdHub } = {}) {
  const queryClient = createQueryClient({ queryRetry: 0 })
  queryClient.setQueryData(listsKey, [groceryListIca, groceryListSystemet])
  queryClient.setQueryData(detailKey, structuredClone(groceryListIcaDetail))
  const view = renderWithProviders(<Probe />, { queryClient, hub: () => hub })
  const detail = () => queryClient.getQueryData<GroceryListDetailResponse>(detailKey)
  const lists = () => queryClient.getQueryData<GroceryListResponse[]>(listsKey)
  return { hub, queryClient, view, detail, lists }
}

const connected = () => screen.findByText('status:connected')

describe('useHouseholdRealtime', () => {
  afterEach(() => vi.useRealTimers())

  it('joins the household and becomes connected', async () => {
    const { hub } = setup()
    expect(screen.getByText('status:connecting')).toBeInTheDocument()
    await connected()
    expect(hub.joined).toEqual([ids.household])
  })

  it('applies item created/updated/deleted events to the open list', async () => {
    const { hub, detail } = setup()
    await connected()
    const eggs = {
      ...groceryItemMilk,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7',
      name: 'Ägg',
      createdAtUtc: '2026-12-04T08:00:00Z',
    }
    act(() => hub.emit('GroceryItemCreated', eggs))
    expect(detail()?.items.map((i) => i.name)).toEqual(['Mjölk', 'Bröd', 'Ägg'])
    act(() =>
      hub.emit('GroceryItemUpdated', {
        ...groceryItemMilk,
        isChecked: true,
        updatedAtUtc: '2026-12-04T09:00:00Z',
      }),
    )
    expect(detail()?.items[0].isChecked).toBe(true)
    act(() =>
      hub.emit('GroceryItemDeleted', {
        householdId: ids.household,
        groceryListId: ids.groceryListIca,
        groceryItemId: groceryItemBread.id,
      }),
    )
    expect(detail()?.items.map((i) => i.name)).toEqual(['Mjölk', 'Ägg'])
  })

  it('applies list events and invalidates a deleted list', async () => {
    const { hub, queryClient, lists, detail } = setup()
    await connected()
    act(() => hub.emit('GroceryListUpdated', { ...groceryListIca, name: 'Willys' }))
    expect(lists()?.[0].name).toBe('Willys')
    expect(detail()?.name).toBe('Willys')
    act(() =>
      hub.emit('GroceryListDeleted', {
        householdId: ids.household,
        groceryListId: ids.groceryListIca,
      }),
    )
    expect(lists()?.map((l) => l.name)).toEqual(['Systemet'])
    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true)
  })

  it('does not lose an event that arrives during a refetch', async () => {
    const kaffe = {
      ...groceryItemMilk,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8',
      name: 'Kaffe',
      createdAtUtc: '2026-12-04T09:00:00Z',
    }
    let calls = 0
    server.use(
      http.get(`${base}/${ids.groceryListIca}`, async () => {
        calls += 1
        // The first response was read before Kaffe was saved; later ones include it.
        if (calls === 1) {
          await delay(80)
          return HttpResponse.json(groceryListIcaDetail)
        }
        return HttpResponse.json({
          ...groceryListIcaDetail,
          items: [...groceryListIcaDetail.items, kaffe],
        })
      }),
    )
    const hub = createFakeHouseholdHub()
    const queryClient = createQueryClient({ queryRetry: 0 })
    function Watch() {
      useGroceryList(ids.household, ids.groceryListIca)
      return <Probe />
    }
    renderWithProviders(<Watch />, { queryClient, hub: () => hub })
    await connected()
    await waitFor(() => expect(queryClient.isFetching()).toBe(1))
    act(() => hub.emit('GroceryItemCreated', kaffe))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    await waitFor(() =>
      expect(
        queryClient.getQueryData<GroceryListDetailResponse>(detailKey)?.items.map((i) => i.name),
      ).toEqual(['Mjölk', 'Bröd', 'Kaffe']),
    )
  })

  it('ignores list events for another household', async () => {
    const { hub, lists } = setup()
    await connected()
    const before = lists()
    act(() => hub.emit('GroceryListCreated', { ...groceryListIca, id: 'x', householdId: 'other' }))
    act(() =>
      hub.emit('GroceryListDeleted', { householdId: 'other', groceryListId: ids.groceryListIca }),
    )
    expect(lists()).toBe(before)
  })

  it('skips events for items with a pending mutation', async () => {
    server.use(
      http.put(`${base}/${ids.groceryListIca}/items/:itemId`, async () => {
        await delay(100)
        return HttpResponse.json({
          ...groceryItemMilk,
          isChecked: true,
          updatedAtUtc: '2026-12-04T09:00:02Z',
        })
      }),
    )
    const hub = createFakeHouseholdHub()
    const queryClient = createQueryClient({ queryRetry: 0 })
    queryClient.setQueryData(detailKey, structuredClone(groceryListIcaDetail))
    function Both() {
      const update = useUpdateGroceryItem(ids.household, ids.groceryListIca)
      const tick = () =>
        update.mutate({
          itemId: groceryItemMilk.id,
          name: 'Mjölk',
          quantity: '2 l',
          category: null,
          pantryItemId: null,
          pantryQuantity: null,
          isChecked: true,
        })
      return (
        <>
          <button onClick={tick}>Bocka</button>
          <Probe />
        </>
      )
    }
    renderWithProviders(<Both />, { queryClient, hub: () => hub })
    await connected()
    fireEvent.click(screen.getByRole('button', { name: 'Bocka' }))
    await waitFor(() => expect(queryClient.isMutating()).toBe(1))
    // An older event (e.g. someone else's earlier change) must not undo the pending tick.
    act(() =>
      hub.emit('GroceryItemUpdated', {
        ...groceryItemMilk,
        isChecked: false,
        updatedAtUtc: '2026-12-04T09:00:01Z',
      }),
    )
    const milk = () =>
      queryClient
        .getQueryData<GroceryListDetailResponse>(detailKey)
        ?.items.find((i) => i.id === groceryItemMilk.id)
    expect(milk()?.isChecked).toBe(true)
    await waitFor(() => expect(queryClient.isMutating()).toBe(0))
    expect(milk()?.isChecked).toBe(true)
  })

  it('refetches grocery queries after reconnect', async () => {
    const { hub, queryClient } = setup()
    await connected()
    act(() => hub.simulateReconnecting())
    expect(await screen.findByText('status:reconnecting')).toBeInTheDocument()
    // Fresh data again (the first connect already invalidated); reconnecting must invalidate anew.
    queryClient.setQueryData(detailKey, structuredClone(groceryListIcaDetail))
    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(false)
    act(() => hub.simulateReconnected())
    await connected()
    expect(hub.joined).toEqual([ids.household, ids.household])
    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true)
  })

  it('refetches the pantry queries after every connect and reconnect', async () => {
    const { hub, queryClient } = setup()
    const listKey = pantryKeys.list(ids.household)
    const attentionKey = pantryKeys.needsAttention(ids.household)
    const invalidated = () =>
      [listKey, attentionKey].map((key) => queryClient.getQueryState(key)?.isInvalidated)
    const fresh = () => {
      queryClient.setQueryData(listKey, [])
      queryClient.setQueryData(attentionKey, { items: [], totalCount: 0 })
      expect(invalidated()).toEqual([false, false])
    }
    // Data that is cached before the connection is up is invalidated by the first connect.
    fresh()
    await connected()
    expect(invalidated()).toEqual([true, true])
    act(() => hub.simulateReconnecting())
    fresh()
    act(() => hub.simulateReconnected())
    await waitFor(() => expect(invalidated()).toEqual([true, true]))
  })

  it('applies pantry events through the one connection', async () => {
    const { hub, queryClient } = setup()
    await connected()
    queryClient.setQueryData(pantryKeys.list(ids.household), [pantryPasta])
    act(() => hub.emit('PantryItemCreated', pantryMilk))
    expect(
      queryClient
        .getQueryData<PantryItemResponse[]>(pantryKeys.list(ids.household))
        ?.map((i) => i.name),
    ).toEqual(['Mjölk', 'Pasta'])
    expect(hub.starts).toBe(1)
  })

  it('restarts with back-off after close', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { hub } = setup()
    await connected()
    hub.failNextStarts(1)
    act(() => hub.simulateClose())
    expect(await screen.findByText('status:offline')).toBeInTheDocument()
    expect(hub.starts).toBe(1)
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(hub.starts).toBe(2) // failed
    // Second retry waits 5 s (with a margin for real time leaking into the fake clock).
    await act(() => vi.advanceTimersByTimeAsync(4_800))
    expect(hub.starts).toBe(2)
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(hub.starts).toBe(3)
    await connected()
  })

  it('restarts on visibilitychange when disconnected', async () => {
    const { hub } = setup()
    await connected()
    act(() => hub.simulateClose())
    await screen.findByText('status:offline')
    fireEvent(document, new Event('visibilitychange'))
    await connected()
    expect(hub.starts).toBe(2)
  })

  it('is unavailable without retrying when the server refuses the join', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const hub = createFakeHouseholdHub()
    hub.rejectJoin()
    setup({ hub })
    expect(await screen.findByText('status:unavailable')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(hub.starts).toBe(1)
    expect(hub.stops).toBe(1)
  })

  it('tries again when the tab becomes visible after a refused join', async () => {
    const hub = createFakeHouseholdHub()
    hub.rejectJoin()
    setup({ hub })
    await screen.findByText('status:unavailable')
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(hub.starts).toBe(2))
  })

  it('stops and leaves on unmount', async () => {
    const { hub, view } = setup()
    await connected()
    view.unmount()
    await waitFor(() => expect(hub.stops).toBe(1))
    expect(hub.left).toEqual([ids.household])
  })
})
