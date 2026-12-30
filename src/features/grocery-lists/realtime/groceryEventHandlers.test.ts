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
  categories: [],
})

function setup(items: GroceryItemResponse[]) {
  const queryClient = new QueryClient()
  const key = groceryListKeys.detail(household, list)
  queryClient.setQueryData(key, detail(items))
  const hub = createFakeHouseholdHub()
  registerGroceryEventHandlers(hub, queryClient, household)
  const cached = () => queryClient.getQueryData<GroceryListDetailResponse>(key)
  const order = () =>
    groupByCategory(cached()?.items ?? [], [
      { name: 'Produce', position: 0 },
      { name: 'Dairy', position: 1 },
    ]).flatMap((g) => g.items.map((i) => `${i.name}:${i.position}`))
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

describe('category events', () => {
  const category = (id: string, name: string, position: number) => ({
    id,
    groceryListId: list,
    name,
    position,
  })

  it('adds, reorders and removes categories made by others', () => {
    const { hub, cached } = setup([])
    const names = () => cached()?.categories.map((c) => c.name)
    hub.emit('GroceryCategoryCreated', category('c1', 'Mejeri', 0))
    hub.emit('GroceryCategoryCreated', category('c2', 'Frukt', 1))
    expect(names()).toEqual(['Mejeri', 'Frukt'])
    hub.emit('GroceryCategoriesReordered', {
      householdId: household,
      groceryListId: list,
      categories: [category('c2', 'Frukt', 0), category('c1', 'Mejeri', 1)],
    })
    expect(names()).toEqual(['Frukt', 'Mejeri'])
    hub.emit('GroceryCategoryDeleted', { householdId: household, groceryListId: list, id: 'c2' })
    expect(names()).toEqual(['Mejeri'])
  })

  it('renames a category made by others and moves its items along', () => {
    const { hub, cached } = setup([
      item('a', 0),
      item('b', 1, { isChecked: true }),
      item('p', 0, { category: 'Produce' }),
    ])
    hub.emit('GroceryCategoryCreated', category('c1', 'Dairy', 0))
    hub.emit('GroceryCategoryCreated', category('c2', 'Produce', 1))
    hub.emit('GroceryCategoryUpdated', category('c1', 'Mejeri', 0))
    expect(cached()?.categories.map((c) => c.name)).toEqual(['Mejeri', 'Produce'])
    expect(cached()?.items.map((i) => `${i.id}:${i.category}`)).toEqual([
      'a:Mejeri',
      'b:Mejeri',
      'p:Produce',
    ])
  })

  it('ignores a category rename for a list it does not hold', () => {
    const { hub, cached } = setup([item('a', 0)])
    hub.emit('GroceryCategoryCreated', category('c1', 'Dairy', 0))
    const before = cached()
    hub.emit('GroceryCategoryUpdated', { ...category('c1', 'Mejeri', 0), groceryListId: 'unknown' })
    expect(cached()).toBe(before)
  })

  it('ignores events for another household', () => {
    const { hub, cached } = setup([])
    hub.emit('GroceryCategoryCreated', category('c1', 'Mejeri', 0))
    const before = cached()
    hub.emit('GroceryCategoryDeleted', { householdId: 'other', groceryListId: list, id: 'c1' })
    hub.emit('GroceryCategoriesReordered', {
      householdId: 'other',
      groceryListId: list,
      categories: [],
    })
    expect(cached()).toBe(before)
  })
})
