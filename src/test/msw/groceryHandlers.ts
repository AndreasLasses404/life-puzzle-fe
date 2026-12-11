import { http, HttpResponse } from 'msw'
import type {
  GroceryItemResponse,
  GroceryListDetailResponse,
  GroceryListResponse,
} from '@/shared/api/types'
import { API_BASE_URL, ids } from './fixtures'
import { page } from './layoutHandlers'
import { server } from './server'

let sequence = 0
const nextId = () => `dddddddd-dddd-4ddd-8ddd-${String(++sequence).padStart(12, '0')}`

/**
 * In-memory grocery lists of the fixture household: GETs reflect earlier POST/PUT/DELETEs.
 * Returns the store so tests can inspect or change it.
 */
export function mockGroceryData(initial: GroceryListDetailResponse[] = []) {
  const lists: GroceryListDetailResponse[] = structuredClone(initial)
  const base = `${API_BASE_URL}/api/households/${ids.household}/grocery-lists`
  const summary = (list: GroceryListDetailResponse): GroceryListResponse => ({
    id: list.id,
    householdId: list.householdId,
    name: list.name,
    createdAtUtc: list.createdAtUtc,
    updatedAtUtc: list.updatedAtUtc,
    shopperMemberId: list.shopperMemberId ?? null,
    status: list.status,
    completedAtUtc: list.completedAtUtc ?? null,
    completedByMemberId: list.completedByMemberId ?? null,
    itemCount: list.items.length,
    checkedItemCount: list.items.filter((i) => i.isChecked).length,
  })
  const find = (id: unknown) => lists.find((l) => l.id === id)
  const notFound = (errorCode: string) =>
    HttpResponse.json({ status: 404, errorCode }, { status: 404 })
  const now = () => new Date().toISOString()

  server.use(
    http.get(base, () =>
      HttpResponse.json(
        page([...lists].sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc)).map(summary)),
      ),
    ),
    http.post(base, async ({ request }) => {
      const { name } = (await request.json()) as { name: string }
      const list = {
        id: nextId(),
        householdId: ids.household,
        name,
        items: [],
        createdAtUtc: now(),
        updatedAtUtc: null,
        status: 'Active' as const,
        completedAtUtc: null,
        completedByMemberId: null,
        itemCount: 0,
        checkedItemCount: 0,
      }
      lists.push(list)
      return HttpResponse.json(summary(list), { status: 201 })
    }),
    http.get(`${base}/:listId`, ({ params }) => {
      const list = find(params.listId)
      return list
        ? HttpResponse.json({ ...list, ...summary(list), items: list.items })
        : notFound('GroceryList.NotFound')
    }),
    http.post(`${base}/:listId/complete`, ({ params }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      Object.assign(list, {
        status: 'Done',
        completedAtUtc: now(),
        completedByMemberId: ids.erik,
        updatedAtUtc: now(),
      })
      return HttpResponse.json(summary(list))
    }),
    http.put(`${base}/:listId`, async ({ params, request }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      Object.assign(list, (await request.json()) as { name: string }, { updatedAtUtc: now() })
      return HttpResponse.json(summary(list))
    }),
    http.put(`${base}/:listId/shopper`, async ({ params, request }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      const { memberId } = (await request.json()) as { memberId: string | null }
      Object.assign(list, { shopperMemberId: memberId, updatedAtUtc: now() })
      return HttpResponse.json(summary(list))
    }),
    http.delete(`${base}/:listId`, ({ params }) => {
      const index = lists.findIndex((l) => l.id === params.listId)
      if (index === -1) return notFound('GroceryList.NotFound')
      lists.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${base}/:listId/items`, async ({ params, request }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      const body = (await request.json()) as {
        name: string
        quantity?: string | null
        category?: string | null
      }
      const item: GroceryItemResponse = {
        id: nextId(),
        groceryListId: list.id,
        name: body.name,
        quantity: body.quantity ?? null,
        category: body.category ?? null,
        isChecked: false,
        createdAtUtc: now(),
        updatedAtUtc: null,
      }
      list.items.push(item)
      return HttpResponse.json(item, { status: 201 })
    }),
    http.put(`${base}/:listId/items/:itemId`, async ({ params, request }) => {
      const item = find(params.listId)?.items.find((i) => i.id === params.itemId)
      if (!item) return notFound('GroceryItem.NotFound')
      // Like the backend, PUT replaces the item: a nullable field left out of the body is cleared.
      const body = (await request.json()) as Partial<GroceryItemResponse>
      Object.assign(item, {
        name: body.name,
        isChecked: body.isChecked,
        quantity: body.quantity ?? null,
        category: body.category ?? null,
        pantryItemId: body.pantryItemId ?? null,
        pantryQuantity: body.pantryQuantity ?? null,
        updatedAtUtc: now(),
      })
      return HttpResponse.json(item)
    }),
    http.delete(`${base}/:listId/items/:itemId`, ({ params }) => {
      const list = find(params.listId)
      const index = list?.items.findIndex((i) => i.id === params.itemId) ?? -1
      if (!list || index === -1) return notFound('GroceryItem.NotFound')
      list.items.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return lists
}
