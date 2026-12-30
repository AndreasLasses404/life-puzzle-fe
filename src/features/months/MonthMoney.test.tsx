import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { formatMoney } from '@/shared/domain/money'
import {
  API_BASE_URL,
  household,
  ids,
  monthDec2026,
  monthDec2026Settled,
  ownerMember,
  partnerMember,
} from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const base = `${API_BASE_URL}/api/households/${household.id}`
const monthUrl = `${base}/months/${ids.monthDec2026}`

const sek = (amount: number) => formatMoney(amount, 'SEK').replace(/\s+/g, ' ')

type Call = { method: string; path: string; body: unknown }

/** Records every write to the month and answers it with `status`. */
function captureWrites(status = 200, body?: unknown) {
  const calls: Call[] = []
  const handle =
    (method: string) =>
    async ({ request }: { request: Request }) => {
      const path = new URL(request.url).pathname.replace(
        `/api/households/${household.id}/months/${ids.monthDec2026}`,
        '',
      )
      calls.push({
        method,
        path,
        body: method === 'DELETE' ? null : await request.json(),
      })
      if (status >= 400) return HttpResponse.json(body ?? { status }, { status })
      return new HttpResponse(null, { status: method === 'DELETE' ? 204 : 200 })
    }
  server.use(
    http.put(monthUrl, handle('PUT')),
    http.post(`${monthUrl}/expenses`, handle('POST')),
    http.post(`${monthUrl}/incomes`, handle('POST')),
    http.put(`${monthUrl}/expenses/:entryId`, handle('PUT')),
    http.put(`${monthUrl}/incomes/:entryId`, handle('PUT')),
    http.delete(`${monthUrl}/expenses/:entryId`, handle('DELETE')),
    http.delete(`${monthUrl}/incomes/:entryId`, handle('DELETE')),
  )
  return calls
}

function entry(id: string, memberId: string, description: string, amount: number, at: string) {
  return {
    id,
    monthId: ids.monthDec2026,
    memberId,
    description,
    amount,
    createdAtUtc: at,
    updatedAtUtc: null,
  }
}

const liv = {
  id: ids.liv,
  householdId: household.id,
  name: 'Liv',
  role: 'Member',
  isLinked: false,
  kind: 'Adult',
  createdAtUtc: '2026-11-01T08:00:00Z',
  updatedAtUtc: null,
}

const monthWithLiv = {
  ...monthDec2026,
  participantIds: [ids.erik, ids.anna, ids.liv],
  incomes: [
    ...monthDec2026.incomes,
    entry('44444444-4444-4444-8444-444444444443', ids.liv, 'Bidrag', 300, '2026-12-01T13:00:00Z'),
  ],
  expenses: [
    ...monthDec2026.expenses,
    entry('55555555-5555-4555-8555-555555555554', ids.liv, 'Present', 250, '2026-12-01T13:00:00Z'),
  ],
  settlement: {
    ...monthDec2026.settlement,
    members: [
      ...monthDec2026.settlement.members,
      {
        memberId: ids.liv,
        name: 'Liv',
        totalIncome: 300,
        totalExpenses: 250,
        foodAccountTransfer: 0,
        leftOver: 50,
        leftOverAfterTransfers: 50,
      },
    ],
  },
}

function mockMembers(...members: unknown[]) {
  server.use(http.get(`${base}/members`, () => HttpResponse.json(page(members))))
}

function asMember(memberId: string) {
  server.use(http.get(base, () => HttpResponse.json({ ...household, role: 'Member', memberId })))
}

async function openMonth() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
  })
  return screen.findByRole('region', { name: 'Dina pengar' })
}

const income = (card: HTMLElement) => within(card).getByLabelText('Månadsinkomst efter skatt')

async function replaceText(input: HTMLElement, value: string) {
  await userEvent.clear(input)
  if (value) await userEvent.type(input, value)
}

describe('the month page money cards', () => {
  afterEach(() => vi.restoreAllMocks())
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData({ months: [monthDec2026] })
  })

  describe('food budget', () => {
    it('blur PUTs the new budget with the unchanged participants', async () => {
      const calls = captureWrites()
      await openMonth()
      const input = screen.getByLabelText('Matbudget per månad')
      await replaceText(input, '9000')
      await userEvent.tab()
      await waitFor(() =>
        expect(calls).toEqual([
          {
            method: 'PUT',
            path: '',
            body: { foodBudget: 9000, participantIds: [ids.erik, ids.anna] },
          },
        ]),
      )
    })

    it('Enter saves once, even when the field blurs afterwards', async () => {
      const calls = captureWrites()
      await openMonth()
      const input = screen.getByLabelText('Matbudget per månad')
      await replaceText(input, '9000')
      await userEvent.keyboard('{Enter}')
      await waitFor(() => expect(calls).toHaveLength(1))
      await userEvent.tab()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(calls).toHaveLength(1)
    })

    it('sends nothing for an unchanged value', async () => {
      const calls = captureWrites()
      await openMonth()
      const input = screen.getByLabelText('Matbudget per månad')
      await userEvent.click(input)
      await userEvent.tab()
      await replaceText(input, '8000')
      await userEvent.tab()
      expect(calls).toEqual([])
    })

    it('shows the schema message and sends nothing for an invalid value', async () => {
      const calls = captureWrites()
      await openMonth()
      const food = screen.getByRole('region', { name: 'Matkonto' })
      await replaceText(within(food).getByLabelText('Matbudget per månad'), 'abc')
      await userEvent.tab()
      expect(await within(food).findByText('Ogiltigt belopp')).toBeInTheDocument()
      await replaceText(within(food).getByLabelText('Matbudget per månad'), '')
      await userEvent.tab()
      expect(await within(food).findByText('Ange ett belopp')).toBeInTheDocument()
      expect(calls).toEqual([])
    })

    it('a failed save shows the error in the Matkonto card', async () => {
      captureWrites(500)
      await openMonth()
      const food = screen.getByRole('region', { name: 'Matkonto' })
      await replaceText(within(food).getByLabelText('Matbudget per månad'), '9000')
      await userEvent.tab()
      expect(await within(food).findByRole('alert')).toBeInTheDocument()
    })

    it('a 404 shows the error and refetches the months list', async () => {
      const listCalls = vi.fn()
      server.use(
        http.get(`${base}/months`, () => {
          listCalls()
          return HttpResponse.json(page([monthDec2026]))
        }),
      )
      captureWrites(404)
      await openMonth()
      const before = listCalls.mock.calls.length
      const food = screen.getByRole('region', { name: 'Matkonto' })
      await replaceText(within(food).getByLabelText('Matbudget per månad'), '9000')
      await userEvent.tab()
      expect(await within(food).findByRole('alert')).toHaveTextContent('Hittades inte.')
      await waitFor(() => expect(listCalls.mock.calls.length).toBeGreaterThan(before))
    })

    it('follows the server when the month changes elsewhere', async () => {
      await openMonth()
      const input = screen.getByLabelText('Matbudget per månad')
      expect(input).toHaveValue('8000')
      mockHouseholdData({ months: [{ ...monthDec2026, foodBudget: 9500 }] })
      window.dispatchEvent(new Event('visibilitychange'))
      await waitFor(() => expect(input).toHaveValue('9500'))
    })
  })

  describe('income', () => {
    const erikSalary = monthDec2026.incomes[0]!

    it('with one entry PUTs it with the new amount and the same description', async () => {
      const calls = captureWrites()
      const card = await openMonth()
      await replaceText(income(card), '45000')
      await userEvent.tab()
      await waitFor(() =>
        expect(calls).toEqual([
          {
            method: 'PUT',
            path: `/incomes/${erikSalary.id}`,
            body: { memberId: ids.erik, description: 'Lön', amount: 45000 },
          },
        ]),
      )
    })

    it('Enter saves too', async () => {
      const calls = captureWrites()
      const card = await openMonth()
      await replaceText(income(card), '45000,50')
      await userEvent.keyboard('{Enter}')
      await waitFor(() =>
        expect(calls.map((c) => c.body)).toEqual([
          { memberId: ids.erik, description: 'Lön', amount: 45000.5 },
        ]),
      )
    })

    it('with no entry POSTs an income described "Lön"', async () => {
      mockHouseholdData({ months: [{ ...monthDec2026, incomes: [monthDec2026.incomes[1]!] }] })
      const calls = captureWrites()
      const card = await openMonth()
      expect(income(card)).toHaveValue('0')
      await replaceText(income(card), '30000')
      await userEvent.tab()
      await waitFor(() =>
        expect(calls).toEqual([
          {
            method: 'POST',
            path: '/incomes',
            body: { memberId: ids.erik, description: 'Lön', amount: 30000 },
          },
        ]),
      )
    })

    describe('with several entries', () => {
      const bonus = entry(
        '44444444-4444-4444-8444-444444444450',
        ids.erik,
        'Bonus',
        5000,
        '2026-12-03T08:00:00Z',
      )
      const extra = entry(
        '44444444-4444-4444-8444-444444444451',
        ids.erik,
        'Extra',
        1000,
        '2026-12-02T08:00:00Z',
      )
      beforeEach(() => {
        mockHouseholdData({
          months: [{ ...monthDec2026, incomes: [bonus, ...monthDec2026.incomes, extra] }],
        })
      })

      it('shows their sum', async () => {
        const card = await openMonth()
        expect(income(card)).toHaveValue('48000')
      })

      it('PUTs the oldest with the new amount and DELETEs the others', async () => {
        const calls = captureWrites()
        const card = await openMonth()
        await replaceText(income(card), '40000')
        await userEvent.tab()
        await waitFor(() => expect(calls).toHaveLength(3))
        expect(calls[0]).toEqual({
          method: 'PUT',
          path: `/incomes/${erikSalary.id}`,
          body: { memberId: ids.erik, description: 'Lön', amount: 40000 },
        })
        expect(calls.slice(1).map((c) => [c.method, c.path])).toEqual([
          ['DELETE', `/incomes/${extra.id}`],
          ['DELETE', `/incomes/${bonus.id}`],
        ])
      })

      it.each([
        ['empty', ''],
        ['zero', '0'],
      ])('saving %s DELETEs every income of the caller', async (_, value) => {
        const calls = captureWrites()
        const card = await openMonth()
        await replaceText(income(card), value)
        await userEvent.tab()
        await waitFor(() => expect(calls).toHaveLength(3))
        expect(calls.every((c) => c.method === 'DELETE')).toBe(true)
        expect(calls.map((c) => c.path).sort()).toEqual(
          [erikSalary.id, bonus.id, extra.id].map((id) => `/incomes/${id}`).sort(),
        )
      })
    })

    it('an invalid value shows its message in the card and sends nothing', async () => {
      const calls = captureWrites()
      const card = await openMonth()
      await replaceText(income(card), '12,345')
      await userEvent.tab()
      expect(await within(card).findByText('Högst två decimaler')).toBeInTheDocument()
      expect(calls).toEqual([])
    })

    it('a failed save shows the error in the card', async () => {
      captureWrites(403, { status: 403, errorCode: 'Entry.NotYourEntry' })
      const card = await openMonth()
      await replaceText(income(card), '45000')
      await userEvent.tab()
      expect(await within(card).findByRole('alert')).toHaveTextContent(
        'Du kan bara ändra dina egna poster och poster för medlemmar utan konto.',
      )
    })
  })

  describe('expenses', () => {
    const rent = monthDec2026.expenses[0]!

    it('✕ DELETEs the expense right away', async () => {
      const calls = captureWrites()
      const card = await openMonth()
      await userEvent.click(within(card).getByRole('button', { name: 'Ta bort Hyra' }))
      await waitFor(() =>
        expect(calls).toEqual([{ method: 'DELETE', path: `/expenses/${rent.id}`, body: null }]),
      )
      expect(screen.queryByRole('alertdialog')).toBeNull()
    })

    it('a failed remove shows the error in the card', async () => {
      captureWrites(500)
      const card = await openMonth()
      await userEvent.click(within(card).getByRole('button', { name: 'Ta bort Hyra' }))
      expect(await within(card).findByRole('alert')).toBeInTheDocument()
    })

    it('adding POSTs the expense for the card member and clears the inputs', async () => {
      const calls = captureWrites(201)
      const card = await openMonth()
      await userEvent.type(within(card).getByLabelText('Utgift'), 'Gym')
      await userEvent.type(within(card).getByLabelText('Belopp'), '350,50')
      await userEvent.click(within(card).getByRole('button', { name: 'Lägg till utgift' }))
      await waitFor(() =>
        expect(calls).toEqual([
          {
            method: 'POST',
            path: '/expenses',
            body: { memberId: ids.erik, description: 'Gym', amount: 350.5 },
          },
        ]),
      )
      await waitFor(() => expect(within(card).getByLabelText('Utgift')).toHaveValue(''))
      expect(within(card).getByLabelText('Belopp')).toHaveValue('')
    })

    it('submitting with Enter in the amount field adds too', async () => {
      const calls = captureWrites(201)
      const card = await openMonth()
      await userEvent.type(within(card).getByLabelText('Utgift'), 'Gym')
      await userEvent.type(within(card).getByLabelText('Belopp'), '350{Enter}')
      await waitFor(() => expect(calls).toHaveLength(1))
    })

    it('an empty description shows the form message and sends nothing', async () => {
      const calls = captureWrites(201)
      const card = await openMonth()
      await userEvent.type(within(card).getByLabelText('Belopp'), '350')
      await userEvent.click(within(card).getByRole('button', { name: 'Lägg till utgift' }))
      expect(await within(card).findByText('Ange en beskrivning')).toBeInTheDocument()
      expect(calls).toEqual([])
    })

    it('an invalid amount shows the form message and sends nothing', async () => {
      const calls = captureWrites(201)
      const card = await openMonth()
      await userEvent.type(within(card).getByLabelText('Utgift'), 'Gym')
      await userEvent.type(within(card).getByLabelText('Belopp'), '0')
      await userEvent.click(within(card).getByRole('button', { name: 'Lägg till utgift' }))
      expect(await within(card).findByText('Beloppet måste vara större än 0')).toBeInTheDocument()
      await userEvent.clear(within(card).getByLabelText('Belopp'))
      await userEvent.type(within(card).getByLabelText('Belopp'), 'abc')
      await userEvent.click(within(card).getByRole('button', { name: 'Lägg till utgift' }))
      expect(await within(card).findByText('Ogiltigt belopp')).toBeInTheDocument()
      expect(calls).toEqual([])
    })

    it('a failed add shows the error and keeps the inputs', async () => {
      captureWrites(400, { status: 400, errorCode: 'Entry.MemberNotParticipant' })
      const card = await openMonth()
      await userEvent.type(within(card).getByLabelText('Utgift'), 'Gym')
      await userEvent.type(within(card).getByLabelText('Belopp'), '350')
      await userEvent.click(within(card).getByRole('button', { name: 'Lägg till utgift' }))
      expect(await within(card).findByRole('alert')).toHaveTextContent(
        'Medlemmen deltar inte i den här månaden.',
      )
      expect(within(card).getByLabelText('Utgift')).toHaveValue('Gym')
    })

    it('tapping the description or the amount opens the edit sheet; saving PUTs it', async () => {
      const calls = captureWrites()
      const card = await openMonth()
      await userEvent.click(within(card).getByText('Hyra'))
      const dialog = await screen.findByRole('dialog', { name: 'Ändra utgift' })
      expect(within(dialog).getByLabelText('Beskrivning')).toHaveValue('Hyra')
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      await userEvent.click(within(card).getByText(sek(12000)))
      const again = await screen.findByRole('dialog', { name: 'Ändra utgift' })
      await userEvent.clear(within(again).getByLabelText('Belopp'))
      await userEvent.type(within(again).getByLabelText('Belopp'), '12500')
      await userEvent.click(within(again).getByRole('button', { name: 'Spara' }))
      await waitFor(() =>
        expect(calls).toEqual([
          {
            method: 'PUT',
            path: `/expenses/${rent.id}`,
            body: { memberId: ids.erik, description: 'Hyra', amount: 12500 },
          },
        ]),
      )
    })
  })

  describe('other members', () => {
    beforeEach(() => {
      mockHouseholdData({ months: [monthWithLiv] })
      mockMembers(ownerMember, partnerMember, liv)
    })

    it('the owner gets a money card for an unlinked member, written with that member id', async () => {
      const calls = captureWrites(201)
      await openMonth()
      const card = await screen.findByRole('region', { name: 'Liv' })
      expect(within(card).getByRole('heading', { name: 'Liv' })).toBeInTheDocument()
      expect(income(card)).toHaveValue('300')
      expect(within(card).getByRole('heading', { name: 'Utgifter' })).toBeInTheDocument()

      await replaceText(income(card), '400')
      await userEvent.tab()
      await waitFor(() => expect(calls).toHaveLength(1))
      expect(calls[0]).toEqual({
        method: 'PUT',
        path: '/incomes/44444444-4444-4444-8444-444444444443',
        body: { memberId: ids.liv, description: 'Bidrag', amount: 400 },
      })

      await userEvent.type(within(card).getByLabelText('Utgift'), 'Bio')
      await userEvent.type(within(card).getByLabelText('Belopp'), '120')
      await userEvent.click(within(card).getByRole('button', { name: 'Lägg till utgift' }))
      await waitFor(() => expect(calls).toHaveLength(2))
      expect(calls[1]).toEqual({
        method: 'POST',
        path: '/expenses',
        body: { memberId: ids.liv, description: 'Bio', amount: 120 },
      })

      await userEvent.click(within(card).getByRole('button', { name: 'Ta bort Present' }))
      await waitFor(() => expect(calls).toHaveLength(3))
      expect(calls[2]).toMatchObject({ method: 'DELETE' })
    })

    it('puts the cards in order and leaves linked Anna in the read-only list', async () => {
      await openMonth()
      const regions = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
      expect(
        regions.slice(regions.indexOf('Matkonto'), regions.indexOf('Resten av hushållet') + 1),
      ).toEqual(['Matkonto', 'Dina pengar', 'Liv', 'Resten av hushållet'])
      const rest = screen.getByRole('region', { name: 'Resten av hushållet' })
      expect(within(rest).getAllByRole('listitem')).toHaveLength(1)
      expect(within(rest).getByText('Anna')).toBeInTheDocument()
      expect(within(rest).queryByText('Liv')).toBeNull()
    })

    it('a plain member gets no card for others, who are read-only', async () => {
      asMember(ids.anna)
      renderWithProviders(null, {
        routes: appRoutes,
        route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
      })
      const mine = await screen.findByRole('region', { name: 'Dina pengar' })
      expect(income(mine)).toHaveValue('35000')
      expect(screen.queryByRole('region', { name: 'Liv' })).toBeNull()
      expect(screen.queryByRole('region', { name: 'Erik' })).toBeNull()
      const rest = screen.getByRole('region', { name: 'Resten av hushållet' })
      const rows = within(rest).getAllByRole('listitem')
      expect(rows.map((r) => (r.textContent ?? '').replace(/\s+/g, ' '))).toEqual([
        `EErikInkomst ${sek(42000)} · Utgifter ${sek(12900)}`,
        `LLivInkomst ${sek(300)} · Utgifter ${sek(250)}`,
      ])
      expect(within(rest).queryAllByRole('button')).toHaveLength(0)
      await userEvent.click(within(rest).getByText('Erik'))
      expect(screen.queryByRole('dialog')).toBeNull()
      // Only the caller's own expense can be edited.
      expect(screen.getAllByLabelText('Utgift')).toHaveLength(1)
    })
  })

  describe('on a settled month', () => {
    it('an owner sees no controls on an unlinked member either', async () => {
      mockHouseholdData({
        months: [{ ...monthWithLiv, status: 'Settled', settledAtUtc: '2026-12-05T12:00:00Z' }],
      })
      mockMembers(ownerMember, partnerMember, liv)
      await openMonth()
      const card = await screen.findByRole('region', { name: 'Liv' })
      expect(within(card).queryAllByRole('textbox')).toHaveLength(0)
      expect(within(card).queryAllByRole('button')).toHaveLength(0)
      expect(within(card).getByText('Present')).toBeInTheDocument()
    })

    it('rows cannot be tapped', async () => {
      mockHouseholdData({ months: [monthDec2026Settled] })
      const card = await openMonth()
      await userEvent.click(within(card).getByText('Hyra'))
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
