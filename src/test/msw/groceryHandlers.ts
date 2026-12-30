import { http, HttpResponse } from 'msw'
import type {
  GroceryItemResponse,
  GroceryItemsReorderedEvent,
  GroceryListDetailResponse,
  GroceryListResponse,
} from '@/shared/api/types'
import { API_BASE_URL, ids } from './fixtures'
import { page } from './layoutHandlers'
import { server } from './server'

/** The server's order inside a (list, raw category) group: position, then oldest first. */
const byPosition = (a: GroceryItemResponse, b: GroceryItemResponse) =>
  a.position - b.position || a.createdAtUtc.localeCompare(b.createdAtUtc)
const groupOf = (list: GroceryListDetailResponse, category: string | null) =>
  list.items.filter((i) => (i.category ?? null) === category).sort(byPosition)
let categorySequence = 0
/**
 * Like the backend: an item's category name links to the list's category of that name (ignoring case)
 * or adds one at the end. Returns the stored name, null for none.
 */
function categoryNamed(list: GroceryListDetailResponse, name: string | null | undefined) {
  const trimmed = name?.trim()
  if (!trimmed) return null
  const existing = list.categories.find((c) => c.name.toUpperCase() === trimmed.toUpperCase())
  if (existing) return existing.name
  list.categories.push({
    id: `cccccccc-cccc-4ccc-8ccc-${String(++categorySequence).padStart(12, '0')}`,
    groceryListId: list.id,
    name: trimmed,
    position: list.categories.length,
  })
  return trimmed
}
/** Where a new item, or one that changed category, goes: the end of its group. */
const endOf = (list: GroceryListDetailResponse, category: string | null) =>
  Math.max(-1, ...groupOf(list, category).map((i) => i.position)) + 1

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
      const { name, copyFromListId } = (await request.json()) as {
        name: string
        copyFromListId?: string | null
      }
      const source = copyFromListId ? find(copyFromListId) : undefined
      if (copyFromListId && !source) return notFound('GroceryList.NotFound')
      const id = nextId()
      const list: GroceryListDetailResponse = {
        id,
        householdId: ids.household,
        name,
        // Like the backend: the source's categories and items, unticked.
        categories: (source?.categories ?? []).map((c) => ({
          ...c,
          id: nextId(),
          groceryListId: id,
        })),
        items: (source?.items ?? []).map((i) => ({
          ...i,
          id: nextId(),
          groceryListId: id,
          isChecked: false,
          createdAtUtc: now(),
          updatedAtUtc: null,
        })),
        createdAtUtc: now(),
        updatedAtUtc: null,
        status: 'Active',
        completedAtUtc: null,
        completedByMemberId: null,
      }
      lists.push(list)
      return HttpResponse.json(summary(list), { status: 201 })
    }),
    http.get(`${base}/:listId`, ({ params }) => {
      const list = find(params.listId)
      return list
        ? HttpResponse.json({ ...list, items: [...list.items].sort(byPosition) })
        : notFound('GroceryList.NotFound')
    }),
    http.put(`${base}/:listId/status`, async ({ params, request }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      const { status } = (await request.json()) as { status: string }
      if (status !== list.status) {
        const done = status === 'Done'
        Object.assign(list, {
          status,
          completedAtUtc: done ? now() : null,
          completedByMemberId: done ? ids.erik : null,
          updatedAtUtc: now(),
        })
      }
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
    http.post(`${base}/:listId/categories`, async ({ params, request }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      const { name } = (await request.json()) as { name: string }
      const trimmed = name.trim()
      if (!trimmed) return HttpResponse.json({ status: 400 }, { status: 400 })
      if (list.categories.some((c) => c.name.toUpperCase() === trimmed.toUpperCase()))
        return HttpResponse.json(
          { status: 409, errorCode: 'GroceryCategory.Conflict' },
          { status: 409 },
        )
      categoryNamed(list, trimmed)
      return HttpResponse.json(list.categories.at(-1), { status: 201 })
    }),
    http.put(`${base}/:listId/categories/order`, async ({ params, request }) => {
      const list = find(params.listId)
      if (!list) return notFound('GroceryList.NotFound')
      const { categoryIds } = (await request.json()) as { categoryIds: string[] }
      // Like the backend: exactly the list's current categories, each once.
      const same =
        categoryIds.length === list.categories.length &&
        new Set(categoryIds).size === categoryIds.length &&
        list.categories.every((c) => categoryIds.includes(c.id))
      if (!same) return HttpResponse.json({ status: 400 }, { status: 400 })
      list.categories = categoryIds.map((id, position) => ({
        ...list.categories.find((c) => c.id === id)!,
        position,
      }))
      return HttpResponse.json(list.categories)
    }),
    http.put(`${base}/:listId/categories/:categoryId`, async ({ params, request }) => {
      const list = find(params.listId)
      const category = list?.categories.find((c) => c.id === params.categoryId)
      if (!list || !category) return notFound('GroceryCategory.NotFound')
      const { name } = (await request.json()) as { name: string }
      const trimmed = name.trim()
      if (!trimmed || trimmed.length > 50)
        return HttpResponse.json({ status: 400 }, { status: 400 })
      // Like the backend: unique within the list ignoring case, other categories only.
      if (
        list.categories.some(
          (c) => c.id !== category.id && c.name.toUpperCase() === trimmed.toUpperCase(),
        )
      )
        return HttpResponse.json(
          { status: 409, errorCode: 'GroceryCategory.Conflict' },
          { status: 409 },
        )
      // The list's items follow the new name.
      for (const item of list.items)
        if (item.category && item.category.toUpperCase() === category.name.toUpperCase())
          item.category = trimmed
      category.name = trimmed
      return HttpResponse.json(category)
    }),
    http.delete(`${base}/:listId/categories/:categoryId`, ({ params }) => {
      const list = find(params.listId)
      const category = list?.categories.find((c) => c.id === params.categoryId)
      if (!list || !category) return notFound('GroceryCategory.NotFound')
      if (list.items.some((i) => i.category === category.name))
        return HttpResponse.json(
          { status: 409, errorCode: 'GroceryCategory.NotEmpty' },
          { status: 409 },
        )
      list.categories = list.categories
        .filter((c) => c.id !== category.id)
        .map((c, position) => ({ ...c, position }))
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
      const category = categoryNamed(list, body.category)
      const item: GroceryItemResponse = {
        id: nextId(),
        groceryListId: list.id,
        name: body.name,
        quantity: body.quantity ?? null,
        category,
        isChecked: false,
        position: endOf(list, category),
        createdAtUtc: now(),
        updatedAtUtc: null,
      }
      list.items.push(item)
      return HttpResponse.json(item, { status: 201 })
    }),
    http.put(`${base}/:listId/items/:itemId`, async ({ params, request }) => {
      const list = find(params.listId)
      const item = list?.items.find((i) => i.id === params.itemId)
      if (!list || !item) return notFound('GroceryItem.NotFound')
      // Like the backend, PUT replaces the item: a nullable field left out of the body is cleared.
      const body = (await request.json()) as Partial<GroceryItemResponse>
      const category = categoryNamed(list, body.category)
      const position = category === (item.category ?? null) ? item.position : endOf(list, category)
      Object.assign(item, {
        position,
        name: body.name,
        isChecked: body.isChecked,
        quantity: body.quantity ?? null,
        category,
        pantryItemId: body.pantryItemId ?? null,
        pantryQuantity: body.pantryQuantity ?? null,
        updatedAtUtc: now(),
      })
      return HttpResponse.json(item)
    }),
    http.put(`${base}/:listId/items/:itemId/position`, async ({ params, request }) => {
      const list = find(params.listId)
      const item = list?.items.find((i) => i.id === params.itemId)
      if (!list || !item) return notFound('GroceryItem.NotFound')
      const body = (await request.json()) as { categoryId?: string | null; position: number }
      if (body.position < 0) return HttpResponse.json({ status: 400 }, { status: 400 })
      const targetCategory = body.categoryId
        ? list.categories.find((c) => c.id === body.categoryId)
        : null
      if (targetCategory === undefined) return notFound('GroceryCategory.NotFound')
      // Like the backend: the target group is renumbered 0..n-1 with the item at the index (last
      // when past the end), the source group too if the category changed. updatedAtUtc stays.
      const source = item.category ?? null
      const target = targetCategory?.name ?? null
      const group = groupOf(list, target).filter((i) => i.id !== item.id)
      group.splice(Math.min(body.position, group.length), 0, item)
      item.category = target
      const changed = [...group]
      if (source !== target) changed.push(...groupOf(list, source))
      for (const [index, member] of changed.entries())
        member.position = index < group.length ? index : index - group.length
      const event: GroceryItemsReorderedEvent = {
        householdId: list.householdId,
        groceryListId: list.id,
        items: structuredClone(changed),
      }
      return HttpResponse.json(event)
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
