import { screen, waitFor, within } from '@testing-library/react'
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
  month: 1,
  foodBudget: 8000,
  participantIds: [ids.erik, ids.anna],
  createdAtUtc: '2027-01-01T00:00:00Z',
  updatedAtUtc: null,
}

interface Posts {
  month: unknown[]
  entries: { kind: 'incomes' | 'expenses'; body: Record<string, unknown> }[]
}

/** Stateful backend: Dec 2026 exists, Jan 2027 appears once POSTed. */
function mockBackend({
  failEntry,
  monthStatus = 201,
  source = true,
}: {
  failEntry?: (body: Record<string, unknown>) => boolean
  monthStatus?: number
  source?: boolean
} = {}) {
  mockHouseholdData({ months: [] })
  const posts: Posts = { month: [], entries: [] }
  let created = false
  let failuresLeft = 1
  server.use(
    http.get(`${base}/${ids.monthDec2026}`, () => HttpResponse.json(monthDec2026)),
    http.get(base, () =>
      HttpResponse.json(page([...(created ? [newMonth] : []), ...(source ? [monthDec2026] : [])])),
    ),
    http.get(`${base}/${newMonthId}`, () =>
      HttpResponse.json({
        ...monthDec2026,
        ...newMonth,
        incomes: [],
        expenses: [],
      }),
    ),
    http.post(base, async ({ request }) => {
      posts.month.push(await request.json())
      if (monthStatus >= 400) {
        created = true
        return HttpResponse.json(
          { status: monthStatus, errorCode: 'Month.AlreadyExists' },
          { status: monthStatus },
        )
      }
      created = true
      return HttpResponse.json(newMonth, { status: 201 })
    }),
    http.post(`${base}/${newMonthId}/:kind`, async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>
      posts.entries.push({ kind: params.kind as 'incomes' | 'expenses', body })
      if (failEntry?.(body) && failuresLeft-- > 0)
        return HttpResponse.json({ status: 500 }, { status: 500 })
      return HttpResponse.json({ id: 'x' }, { status: 201 })
    }),
  )
  return posts
}

async function openForm() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2027-01`,
  })
  expect(await screen.findByText('januari 2027 finns inte än')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Skapa januari' }))
  return screen.findByRole('heading', { name: 'Skapa januari 2027' })
}

describe('CreateMonthForm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T12:00:00'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pre-fills food budget and participants from the source month and lists all entries checked', async () => {
    mockBackend()
    await openForm()
    expect(screen.getByLabelText('Matbudget')).toHaveValue('8000')
    expect(screen.getByRole('checkbox', { name: 'Erik' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Anna' })).toBeChecked()
    const section = screen.getByRole('group', { name: 'Kopiera från december 2026' })
    expect(within(section).getByText('Inkomster')).toBeInTheDocument()
    expect(within(section).getByText('Utgifter')).toBeInTheDocument()
    const boxes = within(section).getAllByRole('checkbox')
    expect(boxes).toHaveLength(5)
    boxes.forEach((b) => expect(b).toBeChecked())
    expect(within(section).getByRole('checkbox', { name: 'Hyra Erik' })).toBeChecked()
    expect(within(section).getByLabelText('Belopp för Hyra')).toHaveValue('12000')
  })

  it('submitting POSTs the month, then only checked entries with edited amounts, then shows the new month', async () => {
    const posts = mockBackend()
    await openForm()
    const section = screen.getByRole('group', { name: 'Kopiera från december 2026' })
    await userEvent.click(within(section).getByRole('checkbox', { name: 'Försäkring Erik' }))
    const rent = within(section).getByLabelText('Belopp för Hyra')
    await userEvent.clear(rent)
    await userEvent.type(rent, '12500,50')
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    await waitFor(() => expect(posts.entries).toHaveLength(4))
    expect(posts.month).toEqual([
      { year: 2027, month: 1, foodBudget: 8000, participantIds: [ids.erik, ids.anna] },
    ])
    expect(posts.entries.map((e) => [e.kind, e.body])).toEqual([
      ['incomes', { memberId: ids.erik, description: 'Lön', amount: 42000 }],
      ['incomes', { memberId: ids.anna, description: 'Lön', amount: 35000 }],
      ['expenses', { memberId: ids.erik, description: 'Hyra', amount: 12500.5 }],
      ['expenses', { memberId: ids.anna, description: 'El', amount: 1240 }],
    ])
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Skapa januari 2027' })).not.toBeInTheDocument()
  })

  it('with no earlier month the form shows no checklist and ticks all members', async () => {
    mockBackend({ source: false })
    await openForm()
    expect(screen.queryByRole('group', { name: /Kopiera från/ })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Erik' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Anna' })).toBeChecked()
  })

  it('unticking a participant disables their entries and keeps edits to the others', async () => {
    mockBackend()
    await openForm()
    const section = screen.getByRole('group', { name: 'Kopiera från december 2026' })
    const rent = within(section).getByLabelText('Belopp för Hyra')
    await userEvent.clear(rent)
    await userEvent.type(rent, '13000')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Anna' }))
    expect(within(section).getByRole('checkbox', { name: 'El Anna' })).toBeDisabled()
    expect(within(section).getAllByText('Inte deltagare')).toHaveLength(2)
    expect(within(section).getByLabelText('Belopp för Hyra')).toHaveValue('13000')
  })

  it('an invalid edited amount shows an inline error and sends nothing', async () => {
    const posts = mockBackend()
    await openForm()
    const section = screen.getByRole('group', { name: 'Kopiera från december 2026' })
    const rent = within(section).getByLabelText('Belopp för Hyra')
    await userEvent.clear(rent)
    await userEvent.type(rent, '0')
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    expect(await within(section).findByText('Beloppet måste vara större än 0')).toBeInTheDocument()
    expect(posts.month).toEqual([])
    expect(posts.entries).toEqual([])
  })

  it("a failing background refetch keeps the user's edits and shows no alert", async () => {
    mockBackend()
    await openForm()
    const section = screen.getByRole('group', { name: 'Kopiera från december 2026' })
    await userEvent.click(within(section).getByRole('checkbox', { name: 'Försäkring Erik' }))
    const rent = within(section).getByLabelText('Belopp för Hyra')
    await userEvent.clear(rent)
    await userEvent.type(rent, '13000')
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
    expect(within(section).getByRole('checkbox', { name: 'Försäkring Erik' })).not.toBeChecked()
    expect(within(section).getByLabelText('Belopp för Hyra')).toHaveValue('13000')
  })

  it('shows a retryable error when the data is missing', async () => {
    mockBackend()
    server.use(
      http.get(`${base}/${ids.monthDec2026}`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    renderWithProviders(null, {
      routes: appRoutes,
      route: `/hushall/${household.id}/ekonomi/manad/2027-01`,
    })
    await screen.findByText('januari 2027 finns inte än')
    await userEvent.click(screen.getByRole('button', { name: 'Skapa januari' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Försök igen' }).length).toBeGreaterThan(0)
  })

  it('Avbryt returns to the missing-month view', async () => {
    mockBackend()
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(screen.getByText('januari 2027 finns inte än')).toBeInTheDocument()
  })

  it('when 1 of 3 entry POSTs fails, shows that entry with "Försök igen"; retry POSTs only it', async () => {
    const posts = mockBackend({ failEntry: (b) => b.description === 'Hyra' })
    await openForm()
    const section = screen.getByRole('group', { name: 'Kopiera från december 2026' })
    await userEvent.click(within(section).getByRole('checkbox', { name: 'Lön Anna' }))
    await userEvent.click(within(section).getByRole('checkbox', { name: 'Lön Erik' }))
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    expect(await screen.findByText('1 post kunde inte kopieras')).toBeInTheDocument()
    expect(screen.getByText(/Hyra/)).toBeInTheDocument()
    posts.entries.length = 0
    await userEvent.click(screen.getByRole('button', { name: 'Försök igen' }))
    await waitFor(() => expect(posts.entries).toHaveLength(1))
    expect(posts.entries[0]).toMatchObject({ kind: 'expenses', body: { description: 'Hyra' } })
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
  })

  it('"Hoppa över" goes to the new month', async () => {
    mockBackend({ failEntry: (b) => b.description === 'Hyra' })
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    await screen.findByText('1 post kunde inte kopieras')
    await userEvent.click(screen.getByRole('button', { name: 'Hoppa över' }))
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
  })

  it('409 Month.AlreadyExists shows the existing month', async () => {
    const posts = mockBackend({ monthStatus: 409 })
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Skapa månad' }))
    expect(await screen.findByRole('tabpanel', { name: 'Utgifter' })).toBeInTheDocument()
    expect(posts.entries).toEqual([])
  })
})
