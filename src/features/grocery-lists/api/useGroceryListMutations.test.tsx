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
import { getLastGroceryListId, setLastGroceryListId } from '../lastGroceryList'
import { groceryListKeys } from './groceryListKeys'
import {
  useCreateGroceryList,
  useDeleteGroceryList,
  useRenameGroceryList,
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

  it('delete removes from lists and clears last-used', async () => {
    server.use(
      http.delete(`${base}/${ids.groceryListIca}`, () => new HttpResponse(null, { status: 204 })),
    )
    setLastGroceryListId(ids.household, ids.groceryListIca)
    const { queryClient, wrapper } = setup()
    const { result } = renderHook(() => useDeleteGroceryList(ids.household), { wrapper })
    act(() => result.current.mutate(ids.groceryListIca))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData<GroceryListResponse[]>(listsKey)).toEqual([groceryListSystemet])
    expect(getLastGroceryListId(ids.household)).toBeNull()
  })
})
