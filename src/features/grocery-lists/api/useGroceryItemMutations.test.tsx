import { act, renderHook, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse, delay } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { ApiError } from '@/shared/api/apiError'
import type { GroceryItemResponse, GroceryListDetailResponse } from '@/shared/api/types'
import {
  API_BASE_URL,
  groceryItemBread,
  groceryItemMilk,
  groceryListIcaDetail,
  ids,
} from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { createProviders } from '@/test/renderWithProviders'
import { groceryListKeys } from './groceryListKeys'
import {
  hasPendingItemMutation,
  useAddGroceryItem,
  useClearCheckedItems,
  useDeleteGroceryItem,
  useMoveGroceryItem,
  useUpdateGroceryItem,
} from './useGroceryItemMutations'

const listUrl = `${API_BASE_URL}/api/households/${ids.household}/grocery-lists/${ids.groceryListIca}`
const detailKey = groceryListKeys.detail(ids.household, ids.groceryListIca)

function setup() {
  const queryClient = createQueryClient({ queryRetry: 0 })
  queryClient.setQueryData(detailKey, structuredClone(groceryListIcaDetail))
  const wrapper = createProviders({ queryClient })
  const cached = () => queryClient.getQueryData<GroceryListDetailResponse>(detailKey)
  const cachedItem = (id: string) => cached()?.items.find((i) => i.id === id)
  return { queryClient, wrapper, cached, cachedItem }
}

const milkUpdate = (isChecked: boolean) => ({
  itemId: groceryItemMilk.id,
  name: groceryItemMilk.name,
  quantity: groceryItemMilk.quantity,
  category: null,
  pantryItemId: null,
  pantryQuantity: null,
  isChecked,
})

function echoPut(delayMs = 0) {
  let n = 0
  server.use(
    http.put(`${listUrl}/items/:itemId`, async ({ request, params }) => {
      n += 1
      const body = (await request.json()) as Partial<GroceryItemResponse>
      await delay(delayMs)
      return HttpResponse.json({
        ...groceryItemMilk,
        ...body,
        id: params.itemId,
        updatedAtUtc: new Date(Date.UTC(2026, 11, 4, 12, 0, n)).toISOString(),
      })
    }),
  )
}

describe('item mutations', () => {
  beforeEach(() => server.resetHandlers())

  it('toggle shows immediately and keeps the server response', async () => {
    echoPut(50)
    const { wrapper, cachedItem } = setup()
    const { result } = renderHook(() => useUpdateGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate(milkUpdate(true)))
    await waitFor(() => expect(cachedItem(groceryItemMilk.id)?.isChecked).toBe(true))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(cachedItem(groceryItemMilk.id)).toMatchObject({
      isChecked: true,
      updatedAtUtc: '2026-12-04T12:00:01.000Z',
    })
  })

  it('toggle twice ends unchecked', async () => {
    echoPut(30)
    const { wrapper, cachedItem, queryClient } = setup()
    const { result } = renderHook(() => useUpdateGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate(milkUpdate(true)))
    act(() => result.current.mutate(milkUpdate(false)))
    await waitFor(() => expect(queryClient.isMutating()).toBe(0))
    expect(cachedItem(groceryItemMilk.id)?.isChecked).toBe(false)
  })

  it('rolls back on 500 and toasts', async () => {
    server.use(
      http.put(`${listUrl}/items/:itemId`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    const { wrapper, cachedItem } = setup()
    const { result } = renderHook(() => useUpdateGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate(milkUpdate(true)))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(cachedItem(groceryItemMilk.id)?.isChecked).toBe(false)
    expect(await screen.findByText('Något gick fel. Försök igen.')).toBeInTheDocument()
  })

  it('refetches on 404 instead of rolling back', async () => {
    server.use(
      http.delete(`${listUrl}/items/:itemId`, () =>
        HttpResponse.json({ status: 404, errorCode: 'GroceryItem.NotFound' }, { status: 404 }),
      ),
    )
    const { wrapper, queryClient, cachedItem } = setup()
    const { result } = renderHook(() => useDeleteGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate({ itemId: groceryItemMilk.id }))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true)
    expect(cachedItem(groceryItemMilk.id)).toBeUndefined()
  })

  it('clear checked restores the failed ones', async () => {
    const extra = { ...groceryItemBread, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', name: 'Smör' }
    server.use(
      http.delete(`${listUrl}/items/:itemId`, ({ params }) =>
        params.itemId === extra.id
          ? HttpResponse.json({ status: 500 }, { status: 500 })
          : new HttpResponse(null, { status: 204 }),
      ),
    )
    const { wrapper, queryClient, cached } = setup()
    queryClient.setQueryData(detailKey, {
      ...groceryListIcaDetail,
      items: [groceryItemMilk, groceryItemBread, extra],
    })
    const { result } = renderHook(() => useClearCheckedItems(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate({ itemIds: [groceryItemBread.id, extra.id] }))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(cached()?.items.map((i) => i.name)).toEqual(['Mjölk', 'Smör'])
    expect(await screen.findByText('Några varor kunde inte tas bort.')).toBeInTheDocument()
  })

  it('add item surfaces GroceryList.Full without a toast', async () => {
    server.use(
      http.post(`${listUrl}/items`, () =>
        HttpResponse.json({ status: 409, errorCode: 'GroceryList.Full' }, { status: 409 }),
      ),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => useAddGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate({ name: 'Ägg', quantity: null, category: null }))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect((result.current.error as ApiError).errorCode).toBe('GroceryList.Full')
    expect(screen.queryByText('Listan är full (max 500 varor).')).not.toBeInTheDocument()
  })

  it('add item inserts the created item', async () => {
    const created = {
      ...groceryItemMilk,
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9',
      name: 'Ägg',
      createdAtUtc: '2026-12-04T08:00:00Z',
    }
    server.use(http.post(`${listUrl}/items`, () => HttpResponse.json(created, { status: 201 })))
    const { wrapper, cached } = setup()
    const { result } = renderHook(() => useAddGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate({ name: 'Ägg', quantity: null, category: null }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(cached()?.items.map((i) => i.name)).toEqual(['Mjölk', 'Bröd', 'Ägg'])
  })

  it('update shows the new category before the server replies', async () => {
    echoPut(100)
    const { wrapper, cachedItem } = setup()
    const { result } = renderHook(() => useUpdateGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate({ ...milkUpdate(false), category: 'Dairy' }))
    await waitFor(() => expect(cachedItem(groceryItemMilk.id)?.category).toBe('Dairy'))
    expect(result.current.isPending).toBe(true)
  })

  it('hasPendingItemMutation is true only while the PUT is in flight', async () => {
    echoPut(50)
    const { wrapper, queryClient } = setup()
    const { result } = renderHook(() => useUpdateGroceryItem(ids.household, ids.groceryListIca), {
      wrapper,
    })
    const pending = (id: string) =>
      hasPendingItemMutation(queryClient, ids.household, ids.groceryListIca, id)
    act(() => result.current.mutate(milkUpdate(true)))
    await waitFor(() => expect(pending(groceryItemMilk.id)).toBe(true))
    expect(pending(groceryItemBread.id)).toBe(false)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(pending(groceryItemMilk.id)).toBe(false)
  })

  describe('move', () => {
    const [a, b, c] = [
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab1',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab2',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaab3',
    ]
    const dairy = (id: string, position: number): GroceryItemResponse => ({
      ...groceryItemMilk,
      id,
      name: id.slice(-2),
      category: 'Dairy',
      position,
      createdAtUtc: `2026-12-02T09:0${position}:00Z`,
    })
    const dairyCategory = {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc01',
      groceryListId: ids.groceryListIca,
      name: 'Dairy',
      position: 0,
    }
    const reorder = (items: GroceryItemResponse[]) => ({
      householdId: ids.household,
      groceryListId: ids.groceryListIca,
      items,
    })
    const order = (items: GroceryItemResponse[] | undefined) =>
      [...(items ?? [])]
        .sort((x, y) => x.position - y.position)
        .map((i) => `${i.name}:${i.position}`)

    function setupMove() {
      const ctx = setup()
      ctx.queryClient.setQueryData(detailKey, {
        ...groceryListIcaDetail,
        categories: [dairyCategory],
        items: [dairy(a, 0), dairy(b, 1), dairy(c, 2)],
      })
      const { result } = renderHook(() => useMoveGroceryItem(ids.household, ids.groceryListIca), {
        wrapper: ctx.wrapper,
      })
      const pending = (id: string) =>
        hasPendingItemMutation(ctx.queryClient, ids.household, ids.groceryListIca, id)
      return { ...ctx, result, pending }
    }

    it('moves in the cache at once, counts as pending and writes every returned item by id', async () => {
      server.use(
        http.put(`${listUrl}/items/:itemId/position`, async () => {
          await delay(300)
          // The server's answer: renumbered group, and updatedAtUtc unchanged.
          return HttpResponse.json(reorder([dairy(c, 0), dairy(a, 1), dairy(b, 2)]))
        }),
      )
      const { result, cached, pending } = setupMove()
      act(() => result.current.mutate({ itemId: c, category: 'Dairy', position: 0 }))
      await waitFor(() => expect(order(cached()?.items)).toEqual(['b3:0', 'b1:1', 'b2:2']))
      expect(pending(c)).toBe(true)
      expect(pending(a)).toBe(false)
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(pending(c)).toBe(false)
      expect(order(cached()?.items)).toEqual(['b3:0', 'b1:1', 'b2:2'])
    })

    it('sends the category and index and shows the server answer over the optimistic one', async () => {
      let body: unknown
      server.use(
        http.put(`${listUrl}/items/:itemId/position`, async ({ request }) => {
          body = await request.json()
          // The server decided differently (someone else moved things): its answer wins.
          return HttpResponse.json(reorder([dairy(b, 0), dairy(a, 1), dairy(c, 2)]))
        }),
      )
      const { result, cached } = setupMove()
      act(() => result.current.mutate({ itemId: c, category: 'Dairy', position: 0 }))
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(body).toEqual({ categoryId: dairyCategory.id, position: 0 })
      expect(order(cached()?.items)).toEqual(['b2:0', 'b1:1', 'b3:2'])
    })

    it('a category the list does not have fails without a request and restores the items', async () => {
      let requests = 0
      server.use(
        http.put(`${listUrl}/items/:itemId/position`, () => {
          requests += 1
          return HttpResponse.json(reorder([]))
        }),
      )
      const { result, cached } = setupMove()
      act(() => result.current.mutate({ itemId: c, category: 'Snacks', position: 0 }))
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(requests).toBe(0)
      expect(order(cached()?.items)).toEqual(['b1:0', 'b2:1', 'b3:2'])
      expect(cached()?.items.every((i) => i.category === 'Dairy')).toBe(true)
    })

    it('restores every item of the changed groups on error and toasts', async () => {
      server.use(
        http.put(`${listUrl}/items/:itemId/position`, () =>
          HttpResponse.json({ status: 500 }, { status: 500 }),
        ),
      )
      const { result, cached } = setupMove()
      act(() => result.current.mutate({ itemId: c, category: null, position: 0 }))
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(order(cached()?.items)).toEqual(['b1:0', 'b2:1', 'b3:2'])
      expect(cached()?.items.every((i) => i.category === 'Dairy')).toBe(true)
      expect(await screen.findByText('Något gick fel. Försök igen.')).toBeInTheDocument()
    })

    it('a slower earlier move cannot overwrite a newer one of the same item', async () => {
      let calls = 0
      server.use(
        http.put(`${listUrl}/items/:itemId/position`, async () => {
          calls += 1
          if (calls === 1) {
            await delay(150)
            return HttpResponse.json(reorder([dairy(c, 0), dairy(a, 1), dairy(b, 2)]))
          }
          return HttpResponse.json(reorder([dairy(a, 0), dairy(b, 1), dairy(c, 2)]))
        }),
      )
      const { result, queryClient, cached } = setupMove()
      act(() => result.current.mutate({ itemId: c, category: 'Dairy', position: 0 }))
      await waitFor(() => expect(calls).toBe(1))
      act(() => result.current.mutate({ itemId: c, category: 'Dairy', position: 2 }))
      await waitFor(() => expect(queryClient.isMutating()).toBe(0))
      expect(order(cached()?.items)).toEqual(['b1:0', 'b2:1', 'b3:2'])
    })

    it('leaves an item with a change of its own in flight alone', async () => {
      server.use(
        http.put(`${listUrl}/items/:itemId/position`, async () => {
          await delay(50)
          return HttpResponse.json(reorder([dairy(c, 0), dairy(a, 1), dairy(b, 2)]))
        }),
        http.put(`${listUrl}/items/:itemId`, async () => {
          await delay(300)
          return HttpResponse.json({ ...dairy(a, 0), isChecked: true })
        }),
      )
      const { result, cachedItem, wrapper } = setupMove()
      const update = renderHook(() => useUpdateGroceryItem(ids.household, ids.groceryListIca), {
        wrapper,
      })
      act(() =>
        update.result.current.mutate({
          ...milkUpdate(true),
          itemId: a,
          name: 'b1',
          category: 'Dairy',
        }),
      )
      await waitFor(() => expect(cachedItem(a)?.isChecked).toBe(true))
      act(() => result.current.mutate({ itemId: c, category: 'Dairy', position: 0 }))
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      // "a" keeps its optimistic tick; the answer's copy of it was not written over it.
      expect(cachedItem(a)).toMatchObject({ isChecked: true, position: 1 })
      expect(cachedItem(c)?.position).toBe(0)
    })
  })
})
