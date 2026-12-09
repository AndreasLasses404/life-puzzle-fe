import { http, HttpResponse } from 'msw'
import type { PantryItemResponse } from '@/shared/api/types'
import { API_BASE_URL, ids } from './fixtures'
import { server } from './server'

let sequence = 0
const nextId = () => `eeeeeeee-eeee-4eee-8eee-${String(++sequence).padStart(12, '0')}`

/** The household's pantry list endpoint (all pages), for tests that handle it themselves. */
export const pantryBase = `${API_BASE_URL}/api/households/${ids.household}/pantry-items`

/**
 * In-memory pantry of the fixture household: GETs reflect earlier POST/PUT/DELETE/adjustments.
 * Filters (`needsAttention`, `lowStock`, `expiringSoon`, `storagePlace`) and paging follow the
 * API. Returns the store so tests can inspect or change it.
 */
export function mockPantryData(initial: PantryItemResponse[] = []) {
  const items: PantryItemResponse[] = structuredClone(initial)
  const find = (id: unknown) => items.find((i) => i.id === id)
  const notFound = () =>
    HttpResponse.json({ status: 404, errorCode: 'PantryItem.NotFound' }, { status: 404 })
  const now = () => new Date().toISOString()

  server.use(
    http.get(pantryBase, ({ request }) => {
      const url = new URL(request.url)
      const flag = (name: string) => url.searchParams.get(name) === 'true'
      const storagePlace = url.searchParams.get('storagePlace')
      const matching = items.filter(
        (i) =>
          (!flag('lowStock') || i.isLowStock) &&
          (!flag('expiringSoon') || i.isExpiringSoon) &&
          (!flag('needsAttention') || i.isLowStock || i.isExpiringSoon) &&
          (!storagePlace || i.storagePlace === storagePlace),
      )
      const pageNumber = Number(url.searchParams.get('page') ?? 1)
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20)
      return HttpResponse.json({
        items: matching.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
        page: pageNumber,
        pageSize,
        totalCount: matching.length,
        totalPages: Math.max(1, Math.ceil(matching.length / pageSize)),
      })
    }),
    http.post(pantryBase, async ({ request }) => {
      const body = (await request.json()) as Partial<PantryItemResponse>
      const item = {
        id: nextId(),
        householdId: ids.household,
        daysUntilExpiry: null,
        isExpiringSoon: false,
        isLowStock: false,
        createdAtUtc: now(),
        updatedAtUtc: null,
        ...body,
      } as PantryItemResponse
      items.push(item)
      return HttpResponse.json(item, { status: 201 })
    }),
    http.get(`${pantryBase}/:itemId`, ({ params }) => {
      const item = find(params.itemId)
      return item ? HttpResponse.json(item) : notFound()
    }),
    http.put(`${pantryBase}/:itemId`, async ({ params, request }) => {
      const item = find(params.itemId)
      if (!item) return notFound()
      Object.assign(item, await request.json(), { updatedAtUtc: now() })
      return HttpResponse.json(item)
    }),
    http.delete(`${pantryBase}/:itemId`, ({ params }) => {
      const index = items.findIndex((i) => i.id === params.itemId)
      if (index === -1) return notFound()
      items.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${pantryBase}/:itemId/adjustments`, async ({ params, request }) => {
      const item = find(params.itemId)
      if (!item) return notFound()
      const { delta } = (await request.json()) as { delta: number }
      item.quantity = Math.max(0, item.quantity + delta)
      item.updatedAtUtc = now()
      return HttpResponse.json(item)
    }),
  )
  return items
}
