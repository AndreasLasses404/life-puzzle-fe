import type { Page, Route } from '@playwright/test'
import type { MonthDetailResponse, SettlementResponse } from '../../src/shared/api/types'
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
export async function mockApi(target: Page) {
  const months: MonthDetailResponse[] = [structuredClone(monthDec2026) as MonthDetailResponse]
  const base = `/api/households/${household.id}`

  await target.route(`${API}/api/**`, async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const method = request.method()

    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS })
    if (method === 'GET') {
      if (pathname === '/api/me/invitations') return json(route, page([]))
      if (pathname === '/api/households') return json(route, page([household]))
      if (pathname === base) return json(route, household)
      if (pathname === `${base}/members`) return json(route, page([ownerMember, partnerMember]))
      if (pathname === `${base}/months`) return json(route, page(months))
      const found = months.find((m) => pathname === `${base}/months/${m.id}`)
      if (found) return json(route, found)
    }
    if (method === 'POST') {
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
