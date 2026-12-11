import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import type { GroceryItemResponse, GroceryListDetailResponse } from '@/shared/api/types'
import { createFakeHouseholdHub } from '@/test/fakeHouseholdHub'
import { groupByCategory } from '../domain/groceryCache'
import { groceryListKeys } from '../api/groceryListKeys'
import { registerGroceryEventHandlers } from './groceryEventHandlers'

const household = 'h1'
const list = 'l1'

const item = (id: string, position: number, overrides: Partial<GroceryItemResponse> = {}) =>
  ({
    id,
    groceryListId: list,
    name: id,
    quantity: null,
    isChecked: false,
    category: 'Dairy',
    position,
    createdAtUtc: '2026-12-01T10:00:00Z',
    updatedAtUtc: null,
    ...overrides,
  }) satisfies GroceryItemResponse

const detail = (items: GroceryItemResponse[]): GroceryListDetailResponse => ({
  id: list,
  householdId: household,
  name: 'ICA',
  items,
  createdAtUtc: '2026-12-01T09:00:00Z',
  updatedAtUtc: null,
  status: 'Active',
  itemCount: items.length,
  checkedItemCount: items.filter((i) => i.isChecked).length,
})

function setup(items: GroceryItemResponse[]) {
  const queryClient = new QueryClient()
  const key = groceryListKeys.detail(household, list)
  queryClient.setQueryData(key, detail(items))
  const hub = createFakeHouseholdHub()
  registerGroceryEventHandlers(hub, queryClient, household)
  const cached = () => queryClient.getQueryData<GroceryListDetailResponse>(key)
  const order = () =>
    groupByCategory(cached()?.items ?? []).flatMap((g) =>
      g.items.map((i) => `${i.name}:${i.position}`),
    )
  return { hub, queryClient, cached, order }
}

describe('GroceryItemsReordered', () => {
  it('reorders the cached items, also across categories', () => {
    const { hub, order, cached } = setup([
      item('a', 0),
      item('b', 1),
      item('c', 2),
      item('p', 0, { category: 'Produce' }),
    ])
    expect(order()).toEqual(['p:0', 'a:0', 'b:1', 'c:2'])
    hub.emit('GroceryItemsReordered', {
      householdId: household,
      groceryListId: list,
      items: [
        item('c', 0),
        item('a', 1),
        item('p', 0, { category: 'Produce' }),
        item('b', 1, { category: 'Produce' }),
      ],
    })
    // b moved into Produce as the last one.
    expect(order()).toEqual(['p:0', 'b:1', 'c:0', 'a:1'])
    expect(cached()?.items.find((i) => i.id === 'b')?.category).toBe('Produce')
  })

  it('applies items that carry the same updatedAtUtc as the cached ones', () => {
    const stamp = '2026-12-02T10:00:00Z'
    const { hub, order } = setup([item('a', 0, { updatedAtUtc: stamp }), item('b', 1)])
    hub.emit('GroceryItemsReordered', {
      householdId: household,
      groceryListId: list,
      items: [item('b', 0), item('a', 1, { updatedAtUtc: stamp })],
    })
    expect(order()).toEqual(['b:0', 'a:1'])
  })

  it('leaves an item with a pending local change unchanged and applies the rest', () => {
    const { hub, queryClient, order, cached } = setup([item('a', 0), item('b', 1), item('c', 2)])
    // A change of ours to "b" is in flight.
    void queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: groceryListKeys.itemMutations(household, list),
        mutationFn: () => new Promise<never>(() => {}),
      })
      .execute({ itemId: 'b' })
    const before = cached()?.items.find((i) => i.id === 'b')
    hub.emit('GroceryItemsReordered', {
      householdId: household,
      groceryListId: list,
      items: [item('c', 0), item('b', 1, { name: 'remote' }), item('a', 2)],
    })
    expect(order()).toEqual(['c:0', 'b:1', 'a:2'])
    expect(cached()?.items.find((i) => i.id === 'b')).toBe(before)
  })

  it('ignores another household and lists it does not hold', () => {
    const { hub, cached } = setup([item('a', 0), item('b', 1)])
    const before = cached()
    hub.emit('GroceryItemsReordered', {
      householdId: 'other',
      groceryListId: list,
      items: [item('b', 0), item('a', 1)],
    })
    hub.emit('GroceryItemsReordered', {
      householdId: household,
      groceryListId: 'unknown',
      items: [item('b', 0, { groceryListId: 'unknown' })],
    })
    expect(cached()).toBe(before)
  })
})
