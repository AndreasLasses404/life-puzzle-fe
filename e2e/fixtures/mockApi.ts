import type { Page, Route } from '@playwright/test'
import type {
  GroceryItemResponse,
  GroceryListDetailResponse,
  MonthDetailResponse,
  SettlementResponse,
} from '../../src/shared/api/types'
import {
  household,
  ids,
  monthDec2026,
  ownerMember,
  partnerMember,
} from '../../src/test/msw/fixtures'

const API = 'http://localhost:5212'

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
}

/** The mock does not recalculate; adding an entry returns this fixed settlement (Anna → Erik 1 690 kr). */
const settlementAfterAdd: SettlementResponse = {
  ...monthDec2026.settlement,
  transfers: [{ fromMemberId: ids.anna, toMemberId: ids.erik, amount: 1690 }],
}

function page<T>(items: T[]) {
  return { items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }
}

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, headers: CORS_HEADERS, json: body })
}

/** In-memory backend: household Hemma with Erik + Anna and December 2026. POSTs show up in later GETs. */
export async function mockApi(
  target: Page,
  { groceryLists: initialLists = [] }: { groceryLists?: GroceryListDetailResponse[] } = {},
) {
  const months: MonthDetailResponse[] = [structuredClone(monthDec2026) as MonthDetailResponse]
  const base = `/api/households/${household.id}`
  const groceryLists: GroceryListDetailResponse[] = structuredClone(initialLists)

  await target.route(`${API}/api/**`, async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()

    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS })
    if (pathname.startsWith(`${base}/grocery-lists`)) {
      return groceryRoute(route, groceryLists, pathname.slice(`${base}/grocery-lists`.length))
    }
    if (method === 'GET') {
      if (pathname === '/api/me/invitations') return json(route, page([]))
      if (pathname === '/api/households') return json(route, page([household]))
      if (pathname === base) return json(route, household)
      if (pathname === `${base}/members`) return json(route, page([ownerMember, partnerMember]))
      if (pathname === `${base}/months`) return json(route, page(months))
      // Home's "Behöver åtgärd" card: an empty pantry keeps it hidden.
      if (pathname === `${base}/pantry-items`) return json(route, page([]))
      const found = months.find((m) => pathname === `${base}/months/${m.id}`)
      if (found) return json(route, found)
    }
    if (method === 'POST') {
      if (pathname === `${base}/months/next`) {
        // Like the backend: copies the latest month (budget, participants, entries) into latest + 1.
        const latest = months.reduce((a, b) =>
          a.year * 12 + a.month >= b.year * 12 + b.month ? a : b,
        )
        const id = crypto.randomUUID()
        const copyEntries = (entries: MonthDetailResponse['incomes']) =>
          entries.map((e) => ({ ...e, id: crypto.randomUUID(), monthId: id }))
        const created: MonthDetailResponse = {
          ...structuredClone(latest),
          id,
          year: latest.month === 12 ? latest.year + 1 : latest.year,
          month: (latest.month % 12) + 1,
          status: 'New',
          settledAtUtc: null,
          copiedFromMonthId: latest.id,
          incomes: copyEntries(latest.incomes),
          expenses: copyEntries(latest.expenses),
          createdAtUtc: new Date().toISOString(),
          updatedAtUtc: null,
        }
        months.push(created)
        return json(route, created, 201)
      }
      if (pathname === `${base}/months`) {
        const body = request.postDataJSON() as {
          year: number
          month: number
          foodBudget: number
          participantIds: string[]
        }
        const created: MonthDetailResponse = {
          ...body,
          id: crypto.randomUUID(),
          householdId: household.id,
          // The backend starts every new month as New.
          status: 'New',
          settledAtUtc: null,
          copiedFromMonthId: null,
          incomes: [],
          expenses: [],
          settlement: { ...monthDec2026.settlement, transfers: [] },
          createdAtUtc: new Date().toISOString(),
          updatedAtUtc: null,
        }
        months.push(created)
        return json(route, created, 201)
      }
      const match = pathname.match(new RegExp(`^${base}/months/([^/]+)/(expenses|incomes)$`))
      const month = months.find((m) => m.id === match?.[1])
      if (match && month) {
        const body = request.postDataJSON() as {
          memberId: string
          description: string
          amount: number
        }
        const entry = {
          ...body,
          id: crypto.randomUUID(),
          monthId: month.id,
          createdAtUtc: new Date().toISOString(),
          updatedAtUtc: null,
        }
        month[match[2] as 'expenses' | 'incomes'].push(entry)
        month.settlement = settlementAfterAdd
        return json(route, entry, 201)
      }
    }
    return json(route, { status: 404, title: `No mock for ${method} ${pathname}` }, 404)
  })
}

/** In-memory grocery lists (start empty). `path` is what follows `.../grocery-lists`. */
function groceryRoute(route: Route, lists: GroceryListDetailResponse[], path: string) {
  const request = route.request()
  const method = request.method()
  const now = () => new Date().toISOString()
  const summary = (l: GroceryListDetailResponse) => ({
    id: l.id,
    householdId: l.householdId,
    name: l.name,
    createdAtUtc: l.createdAtUtc,
    updatedAtUtc: l.updatedAtUtc,
    status: l.status,
    completedAtUtc: l.completedAtUtc ?? null,
    completedByMemberId: l.completedByMemberId ?? null,
    itemCount: l.items.length,
    checkedItemCount: l.items.filter((i) => i.isChecked).length,
  })
  const [, listId, items, itemId, action] = path.split('/')
  const byPosition = (a: GroceryItemResponse, b: GroceryItemResponse) =>
    a.position - b.position || a.createdAtUtc.localeCompare(b.createdAtUtc)
  const list = lists.find((l) => l.id === listId)
  const notFound = () => json(route, { status: 404, errorCode: 'GroceryList.NotFound' }, 404)

  if (!listId) {
    if (method === 'GET') return json(route, page([...lists].reverse().map(summary)))
    if (method === 'POST') {
      const created: GroceryListDetailResponse = {
        id: crypto.randomUUID(),
        householdId: household.id,
        name: (request.postDataJSON() as { name: string }).name,
        categories: [],
        items: [],
        createdAtUtc: now(),
        updatedAtUtc: null,
        status: 'Active',
      }
      lists.push(created)
      return json(route, summary(created), 201)
    }
  }
  if (!list) return notFound()
  if (items === 'categories' && !itemId && method === 'POST') {
    const { name } = request.postDataJSON() as { name: string }
    const created = {
      id: crypto.randomUUID(),
      groceryListId: list.id,
      name: name.trim(),
      position: list.categories.length,
    }
    list.categories.push(created)
    return json(route, created, 201)
  }
  if (items === 'categories' && itemId === 'order' && method === 'PUT') {
    // Like the backend: exactly the list's categories, renumbered in the given order.
    const { categoryIds } = request.postDataJSON() as { categoryIds: string[] }
    const same =
      categoryIds.length === list.categories.length &&
      list.categories.every((c) => categoryIds.includes(c.id))
    if (!same) return json(route, { status: 400 }, 400)
    list.categories = categoryIds.map((id, position) => ({
      ...list.categories.find((c) => c.id === id)!,
      position,
    }))
    return json(route, list.categories)
  }
  if (items === 'categories' && itemId && itemId !== 'order' && !action && method === 'PUT') {
    // Like the backend: a name not used by another category; the list's items follow it.
    const category = list.categories.find((c) => c.id === itemId)
    if (!category) return json(route, { status: 404, errorCode: 'GroceryCategory.NotFound' }, 404)
    const name = (request.postDataJSON() as { name: string }).name.trim()
    if (
      list.categories.some(
        (c) => c.id !== category.id && c.name.toUpperCase() === name.toUpperCase(),
      )
    )
      return json(route, { status: 409, errorCode: 'GroceryCategory.Conflict' }, 409)
    for (const item of list.items)
      if (item.category?.toUpperCase() === category.name.toUpperCase()) item.category = name
    category.name = name
    return json(route, category)
  }
  if (!items) {
    if (method === 'GET') return json(route, { ...list, items: [...list.items].sort(byPosition) })
    if (method === 'PUT') {
      list.name = (request.postDataJSON() as { name: string }).name
      return json(route, summary(list))
    }
    if (method === 'DELETE') {
      lists.splice(lists.indexOf(list), 1)
      return route.fulfill({ status: 204, headers: CORS_HEADERS })
    }
  }
  if (!itemId && method === 'POST') {
    const body = request.postDataJSON() as {
      name: string
      quantity: string | null
      category?: string | null
    }
    // Like the backend, a new category name adds a category to the list.
    const category = body.category?.trim() || null
    if (category && !list.categories.some((c) => c.name === category))
      list.categories.push({
        id: crypto.randomUUID(),
        groceryListId: list.id,
        name: category,
        position: list.categories.length,
      })
    const item: GroceryItemResponse = {
      ...body,
      category,
      id: crypto.randomUUID(),
      groceryListId: list.id,
      isChecked: false,
      position: list.items.filter((i) => (i.category ?? null) === category).length,
      createdAtUtc: now(),
      updatedAtUtc: null,
    }
    list.items.push(item)
    return json(route, item, 201)
  }
  const item = list.items.find((i) => i.id === itemId)
  if (!item) return json(route, { status: 404, errorCode: 'GroceryItem.NotFound' }, 404)
  if (method === 'PUT' && action === 'position') {
    // Like the backend: renumber the target group 0..n-1 (and the source group), return both.
    const body = request.postDataJSON() as { categoryId?: string | null; position: number }
    const targetCategory = body.categoryId
      ? list.categories.find((c) => c.id === body.categoryId)
      : null
    if (targetCategory === undefined)
      return json(route, { status: 404, errorCode: 'GroceryCategory.NotFound' }, 404)
    const source = item.category ?? null
    const target = targetCategory?.name ?? null
    const group = list.items
      .filter((i) => (i.category ?? null) === target && i.id !== item.id)
      .sort(byPosition)
    group.splice(Math.min(body.position, group.length), 0, item)
    item.category = target
    const left =
      source === target
        ? []
        : list.items.filter((i) => (i.category ?? null) === source).sort(byPosition)
    for (const members of [group, left]) members.forEach((m, index) => (m.position = index))
    return json(route, {
      householdId: list.householdId,
      groceryListId: list.id,
      items: [...group, ...left],
    })
  }
  if (method === 'PUT') {
    Object.assign(item, request.postDataJSON(), { updatedAtUtc: now() })
    return json(route, item)
  }
  if (method === 'DELETE') {
    list.items.splice(list.items.indexOf(item), 1)
    return route.fulfill({ status: 204, headers: CORS_HEADERS })
  }
  return notFound()
}
