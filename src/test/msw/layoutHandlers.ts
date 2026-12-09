import { http, HttpResponse } from 'msw'
import type { HouseholdResponse, MonthDetailResponse } from '@/shared/api/types'
import { API_BASE_URL, household, ownerMember, partnerMember } from './fixtures'
import { server } from './server'

export function page<T>(items: T[]) {
  return { items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }
}

/** Mocks what HouseholdLayout and MonthPage request: household(s), members and the months list/details. */
export function mockHouseholdData({
  households = [household],
  months = [],
}: { households?: HouseholdResponse[]; months?: MonthDetailResponse[] } = {}) {
  const base = `${API_BASE_URL}/api/households`
  server.use(
    http.get(base, () => HttpResponse.json(page(households))),
    http.get(`${base}/${household.id}`, () => HttpResponse.json(household)),
    http.get(`${base}/${household.id}/members`, () =>
      HttpResponse.json(page([ownerMember, partnerMember])),
    ),
    // Home lists today's schedule: an empty one unless a test calls `mockScheduleData`.
    http.get(`${base}/${household.id}/schedule-events`, () => HttpResponse.json(page([]))),
    http.get(`${base}/${household.id}/months`, () => HttpResponse.json(page(months))),
    // Home's attention card: nothing needs attention unless a test mocks the pantry.
    http.get(`${base}/${household.id}/pantry-items`, () => HttpResponse.json(page([]))),
    http.get(`${base}/${household.id}/months/:monthId`, ({ params }) => {
      const found = months.find((m) => m.id === params.monthId)
      return found ? HttpResponse.json(found) : HttpResponse.json({ status: 404 }, { status: 404 })
    }),
  )
}
