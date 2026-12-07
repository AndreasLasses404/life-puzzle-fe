import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { API_BASE_URL, household, ids, monthDec2026 } from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const base = `${API_BASE_URL}/api/households/${household.id}/months`
const newMonthId = '66666666-6666-4666-8666-666666666666'

const newMonth = {
  id: newMonthId,
  householdId: household.id,
  year: 2027,
  month: 2,
  foodBudget: 8000,
  participantIds: [ids.erik, ids.anna],
  status: 'Open',
  copiedFromMonthId: null,
  createdAtUtc: '2027-02-01T00:00:00Z',
  updatedAtUtc: null,
}

/** Stateful backend: Dec 2026 exists (unless `source` is false), Feb 2027 appears once POSTed. */
function mockBackend({
  monthStatus = 201,
  source = true,
}: { monthStatus?: number; source?: boolean } = {}) {
  mockHouseholdData({ months: [] })
  const posts: { month: unknown[]; other: string[] } = { month: [], other: [] }
  let created = false
  server.use(
    http.get(`${base}/${ids.monthDec2026}`, () => HttpResponse.json(monthDec2026)),
    http.get(base, () =>
      HttpResponse.json(page([...(created ? [newMonth] : []), ...(source ? [monthDec2026] : [])])),
    ),
    http.get(`${base}/${newMonthId}`, () =>
      HttpResponse.json({ ...monthDec2026, ...newMonth, incomes: [], expenses: [] }),
    ),
    http.post(base, async ({ request }) => {
      posts.month.push(await request.json())
      created = true
      if (monthStatus >= 400)
        return HttpResponse.json(
          { status: monthStatus, errorCode: 'Month.AlreadyExists' },
          { status: monthStatus },
        )
      return HttpResponse.json(newMonth, { status: 201 })
    }),
    http.post(`${base}/*`, ({ request }) => {
      posts.other.push(request.url)
      return HttpResponse.json({ status: 500 }, { status: 500 })
    }),
  )
  return posts
}

/** Feb 2027 is two months after Dec 2026, so the plain form opens directly. */
async function openForm() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2027-02`,
  })
  expect(await screen.findByText('februari 2027 finns inte än')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Skapa februari' }))
  return screen.findByRole('heading', { name: 'Skapa februari 2027' })
}

describe('CreateMonthForm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-02-05T12:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pre-fills food budget and participants from the nearest earlier month, with no entry checklist', async () => {
    mockBackend()
    await openForm()
    expect(screen.getByLabelText('Matbudget')).toHaveValue('8000')
    expect(screen.getByRole('checkbox', { name: 'Erik' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Anna' })).toBeChecked()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.queryByText('Inkomster')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /Kopiera från/ })).not.toBeInTheDocument()
  })

  it('with no earlier month it has an empty budget and all members ticked', async () => {
    mockBackend({ source: false })
    await openForm()
    expect(screen.getByLabelText('Matbudget')).toHaveValue('')
    expect(screen.getByRole('checkbox', { name: 'Erik' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Anna' })).toBeChecked()
  })

  it('submitting sends a single POST /months and shows the new month', async () => {
    const posts = mockBackend()
    await openForm()
    const budget = screen.getByLabelText('Matbudget')
    await userEvent.clear(budget)
    await userEvent.type(budget, '7500')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Anna' }))
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(posts.month).toEqual([
      { year: 2027, month: 2, foodBudget: 7500, participantIds: [ids.erik] },
    ])
    expect(posts.other).toEqual([])
    expect(screen.queryByRole('heading', { name: 'Skapa februari 2027' })).not.toBeInTheDocument()
  })

  it('an invalid budget shows an inline error and sends nothing', async () => {
    const posts = mockBackend()
    await openForm()
    const budget = screen.getByLabelText('Matbudget')
    await userEvent.clear(budget)
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    await waitFor(() => expect(budget).toHaveAttribute('aria-invalid', 'true'))
    expect(posts.month).toEqual([])
  })

  it("a failing background refetch keeps the user's edits and shows no alert", async () => {
    mockBackend()
    await openForm()
    const budget = screen.getByLabelText('Matbudget')
    await userEvent.clear(budget)
    await userEvent.type(budget, '9000')
    let refetches = 0
    server.use(
      http.get(base, () => {
        refetches++
        return HttpResponse.json({ status: 500 }, { status: 500 })
      }),
    )
    window.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(refetches).toBeGreaterThan(0))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Matbudget')).toHaveValue('9000')
  })

  it('Avbryt returns to the missing-month view', async () => {
    mockBackend()
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(screen.getByText('februari 2027 finns inte än')).toBeInTheDocument()
  })

  it('409 Month.AlreadyExists shows the existing month', async () => {
    const posts = mockBackend({ monthStatus: 409 })
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(posts.month).toHaveLength(1)
  })
})
