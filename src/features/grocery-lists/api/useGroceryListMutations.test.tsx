import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import type { GroceryListDetailResponse, GroceryListResponse } from '@/shared/api/types'
import {
  API_BASE_URL,
  groceryListIca,
  groceryListIcaDetail,
  groceryListSystemet,
  ids,
} from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { createProviders } from '@/test/renderWithProviders'
import { groceryListKeys } from './groceryListKeys'
import {
  useCompleteGroceryList,
  useCreateGroceryList,
  useDeleteGroceryList,
  useImportLowStockItems,
  useRenameGroceryList,
  useSetGroceryListShopper,
} from './useGroceryListMutations'

const base = `${API_BASE_URL}/api/households/${ids.household}/grocery-lists`
const listsKey = groceryListKeys.lists(ids.household)
const detailKey = groceryListKeys.detail(ids.household, ids.groceryListIca)

function setup() {
  const queryClient = createQueryClient({ queryRetry: 0 })
  queryClient.setQueryData(listsKey, [groceryListIca, groceryListSystemet])
  queryClient.setQueryData(detailKey, groceryListIcaDetail)
  return { queryClient, wrapper: createProviders({ queryClient }) }
}

describe('list mutations', () => {
  it('create inserts the list first', async () => {
    const created = {
      ...groceryListIca,
      id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      name: 'Helgen',
      createdAtUtc: '2026-12-04T08:00:00Z',
    }
    server.use(http.post(base, () => HttpResponse.json(created, { status: 201 })))
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useCreateGroceryList(ids.household), { wrapper })
    act(() => result.current.mutate('Helgen'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(created)
    expect(queryClient.getQueryData<GroceryListResponse[]>(listsKey)?.map((l) => l.name)).toEqual([
      'Helgen',
      'ICA',
      'Systemet',
    ])
  })

  it('create sends copyFromListId when given, and only the name otherwise', async () => {
    const bodies: unknown[] = []
    server.use(
      http.post(base, async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({ ...groceryListIca, id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2' })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => useCreateGroceryList(ids.household), { wrapper })
    await act(() =>
      result.current.mutateAsync({ name: 'Kopia', copyFromListId: ids.groceryListSystemet }),
    )
    await act(() => result.current.mutateAsync({ name: 'Tom' }))
    expect(bodies).toEqual([
      { name: 'Kopia', copyFromListId: ids.groceryListSystemet },
      { name: 'Tom' },
    ])
  })

  it('import low-stock posts without a body and refreshes the list and its detail', async () => {
    let called = 0
    server.use(
      http.post(`${base}/${ids.groceryListIca}/low-stock-imports`, () => {
        called += 1
        return HttpResponse.json({ addedItems: [] })
      }),
    )
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useImportLowStockItems(ids.household), { wrapper })
    act(() => result.current.mutate(ids.groceryListIca))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(called).toBe(1)
    expect(result.current.data).toEqual({ addedItems: [] })
    expect(queryClient.getQueryState(listsKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true)
  })

  it('import low-stock fails without touching the cache', async () => {
    server.use(
      http.post(`${base}/${ids.groceryListIca}/low-stock-imports`, () =>
        HttpResponse.json({ status: 404, errorCode: 'GroceryList.NotFound' }, { status: 404 }),
      ),
    )
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useImportLowStockItems(ids.household), { wrapper })
    act(() => result.current.mutate(ids.groceryListIca))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(queryClient.getQueryState(listsKey)?.isInvalidated).toBe(false)
  })

  it('rename updates lists and detail', async () => {
    const renamed = { ...groceryListIca, name: 'Willys', updatedAtUtc: '2026-12-04T08:00:00Z' }
    server.use(http.put(`${base}/${ids.groceryListIca}`, () => HttpResponse.json(renamed)))
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useRenameGroceryList(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate('Willys'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData<GroceryListResponse[]>(listsKey)?.[0].name).toBe('Willys')
    expect(queryClient.getQueryData<GroceryListDetailResponse>(detailKey)?.name).toBe('Willys')
  })

  describe('set shopper', () => {
    const shopperUrl = `${base}/${ids.groceryListIca}/shopper`
    const shopperOf = (queryClient: ReturnType<typeof setup>['queryClient']) => ({
      list: queryClient.getQueryData<GroceryListResponse[]>(listsKey)?.[0].shopperMemberId,
      detail: queryClient.getQueryData<GroceryListDetailResponse>(detailKey)?.shopperMemberId,
    })

    it('sets the cache before the request resolves, then writes the response', async () => {
      let release: () => void = () => {}
      const gate = new Promise<void>((resolve) => (release = resolve))
      let body: unknown
      server.use(
        http.put(shopperUrl, async ({ request }) => {
          body = await request.json()
          await gate
          return HttpResponse.json({
            ...groceryListIca,
            shopperMemberId: ids.erik,
            updatedAtUtc: '2026-12-04T08:00:00Z',
          })
        }),
      )
      const { queryClient, wrapper } = setup()
      const { result } = renderHook(
        () => useSetGroceryListShopper(ids.household, ids.groceryListIca),
        { wrapper },
      )
      act(() => result.current.mutate(ids.erik))
      await waitFor(() =>
        expect(shopperOf(queryClient)).toEqual({ list: ids.erik, detail: ids.erik }),
      )
      expect(result.current.isPending).toBe(true)
      release()
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(body).toEqual({ memberId: ids.erik })
      expect(queryClient.getQueryData<GroceryListResponse[]>(listsKey)?.[0].updatedAtUtc).toBe(
        '2026-12-04T08:00:00Z',
      )
      expect(queryClient.getQueryData<GroceryListDetailResponse>(detailKey)?.updatedAtUtc).toBe(
        '2026-12-04T08:00:00Z',
      )
    })

    it('sends null to clear the shopper', async () => {
      let body: unknown
      server.use(
        http.put(shopperUrl, async ({ request }) => {
          body = await request.json()
          return HttpResponse.json({ ...groceryListIca, shopperMemberId: null })
        }),
      )
      const { queryClient, wrapper } = setup()
      queryClient.setQueryData(listsKey, [{ ...groceryListIca, shopperMemberId: ids.anna }])
      queryClient.setQueryData(detailKey, { ...groceryListIcaDetail, shopperMemberId: ids.anna })
      const { result } = renderHook(
        () => useSetGroceryListShopper(ids.household, ids.groceryListIca),
        { wrapper },
      )
      act(() => result.current.mutate(null))
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(body).toEqual({ memberId: null })
      expect(shopperOf(queryClient)).toEqual({ list: null, detail: null })
    })

    it('restores the previous shopper on a 400', async () => {
      server.use(
        http.put(shopperUrl, () =>
          HttpResponse.json({ status: 400, errorCode: 'Member.NotFound' }, { status: 400 }),
        ),
      )
      const { queryClient, wrapper } = setup()
      queryClient.setQueryData(listsKey, [{ ...groceryListIca, shopperMemberId: ids.anna }])
      queryClient.setQueryData(detailKey, { ...groceryListIcaDetail, shopperMemberId: ids.anna })
      const { result } = renderHook(
        () => useSetGroceryListShopper(ids.household, ids.groceryListIca),
        { wrapper },
      )
      act(() => result.current.mutate(ids.erik))
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(shopperOf(queryClient)).toEqual({ list: ids.anna, detail: ids.anna })
    })

    it('invalidates the list queries instead of restoring on a 404', async () => {
      server.use(
        http.put(shopperUrl, () =>
          HttpResponse.json({ status: 404, errorCode: 'GroceryList.NotFound' }, { status: 404 }),
        ),
      )
      const { queryClient, wrapper } = setup()
      const { result } = renderHook(
        () => useSetGroceryListShopper(ids.household, ids.groceryListIca),
        { wrapper },
      )
      act(() => result.current.mutate(ids.erik))
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect(queryClient.getQueryState(listsKey)?.isInvalidated).toBe(true)
      expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true)
      expect(shopperOf(queryClient)).toEqual({ list: ids.erik, detail: ids.erik })
    })
  })

  it('complete marks the list done in lists and detail', async () => {
    const completed = {
      ...groceryListIca,
      status: 'Done' as const,
      completedAtUtc: '2026-12-05T12:00:00Z',
      completedByMemberId: ids.erik,
    }
    const requests: unknown[] = []
    server.use(
      http.put(`${base}/${ids.groceryListIca}/status`, async ({ request }) => {
        requests.push(await request.json())
        return HttpResponse.json(completed)
      }),
    )
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useCompleteGroceryList(ids.household, ids.groceryListIca), {
      wrapper,
    })
    act(() => result.current.mutate())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requests).toEqual([{ status: 'Done' }])
    expect(queryClient.getQueryData<GroceryListResponse[]>(listsKey)?.[0]).toEqual(completed)
    expect(queryClient.getQueryData<GroceryListDetailResponse>(detailKey)).toMatchObject({
      status: 'Done',
      completedAtUtc: '2026-12-05T12:00:00Z',
      completedByMemberId: ids.erik,
      items: groceryListIcaDetail.items,
    })
  })

  it('delete removes from lists', async () => {
    server.use(
      http.delete(`${base}/${ids.groceryListIca}`, () => new HttpResponse(null, { status: 204 })),
    )
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useDeleteGroceryList(ids.household), { wrapper })
    act(() => result.current.mutate(ids.groceryListIca))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData<GroceryListResponse[]>(listsKey)).toEqual([groceryListSystemet])
  })
})
