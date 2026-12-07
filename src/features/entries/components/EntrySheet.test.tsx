import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import {
  API_BASE_URL,
  household,
  ids,
  monthDec2026,
  ownerMember,
  partnerMember,
} from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const monthBase = `${API_BASE_URL}/api/households/${household.id}/months/${ids.monthDec2026}`

async function openMonth() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
  })
  await screen.findByRole('tabpanel', { name: 'Utgifter' })
}

async function openAddSheet() {
  await openMonth()
  await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
  return screen.findByRole('dialog', { name: 'Ny utgift' })
}

function captureRequest(
  method: 'post' | 'put' | 'delete',
  path: string,
  status = 200,
  body?: unknown,
) {
  const calls: unknown[] = []
  server.use(
    http[method](`${monthBase}/${path}`, async ({ request }) => {
      calls.push(method === 'delete' ? null : await request.json())
      return status >= 400
        ? HttpResponse.json(body ?? { status }, { status })
        : new HttpResponse(null, { status: method === 'delete' ? 204 : 200 })
    }),
  )
  return calls
}

describe('EntrySheet', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData({ months: [monthDec2026] })
  })

  it('adds an expense with the member pre-selected and closes', async () => {
    const calls = captureRequest('post', 'expenses', 201, undefined)
    const dialog = await openAddSheet()
    expect(within(dialog).getByRole('radio', { name: 'Erik' })).toBeChecked()
    expect(within(dialog).getByLabelText('Belopp')).toHaveFocus()
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '450')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Internet')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    await waitFor(() =>
      expect(calls).toEqual([{ memberId: ids.erik, description: 'Internet', amount: 450 }]),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('the Inkomst segment posts to incomes', async () => {
    const calls = captureRequest('post', 'incomes', 201, undefined)
    const dialog = await openAddSheet()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Inkomst' }))
    expect(screen.getByRole('dialog', { name: 'Ny inkomst' })).toBeInTheDocument()
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '1 000,50')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Bonus')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    await waitFor(() =>
      expect(calls).toEqual([{ memberId: ids.erik, description: 'Bonus', amount: 1000.5 }]),
    )
  })

  it('with no guessable member nothing is pre-selected and submitting shows "Välj vem"', async () => {
    const calls = captureRequest('post', 'expenses', 201, undefined)
    renderWithProviders(null, {
      routes: appRoutes,
      route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
      auth: { user: { uid: 'u2', email: 'k@example.com', displayName: 'Kalle' } },
    })
    await screen.findByRole('tabpanel', { name: 'Utgifter' })
    await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ny utgift' })
    expect(within(dialog).queryByRole('radio', { checked: true, name: /Erik|Anna/ })).toBeNull()
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '100')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Mat')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    expect(await within(dialog).findByText('Välj vem')).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('amount "12,345" shows "Högst två decimaler" and does not POST', async () => {
    const calls = captureRequest('post', 'expenses', 201, undefined)
    const dialog = await openAddSheet()
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '12,345')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'X')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    expect(await within(dialog).findByText('Högst två decimaler')).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('tapping a row opens the sheet pre-filled; saving PUTs the entry', async () => {
    const calls = captureRequest('put', `expenses/${ids.rentErik}`)
    await openMonth()
    const panel = screen.getByRole('tabpanel', { name: 'Utgifter' })
    await userEvent.click(within(panel).getByRole('button', { name: /Hyra/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ändra utgift' })
    expect(within(dialog).getByLabelText('Belopp')).toHaveValue('12000')
    expect(within(dialog).getByLabelText('Beskrivning')).toHaveValue('Hyra')
    expect(within(dialog).getByRole('radio', { name: 'Erik' })).toBeChecked()
    await userEvent.clear(within(dialog).getByLabelText('Belopp'))
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '12500')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    await waitFor(() =>
      expect(calls).toEqual([{ memberId: ids.erik, description: 'Hyra', amount: 12500 }]),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('editing an entry pre-fills the amount with a decimal comma', async () => {
    mockHouseholdData({
      months: [
        {
          ...monthDec2026,
          expenses: monthDec2026.expenses.map((e) =>
            e.id === ids.rentErik ? { ...e, amount: 1240.5 } : e,
          ),
        },
      ],
    })
    await openMonth()
    const panel = screen.getByRole('tabpanel', { name: 'Utgifter' })
    await userEvent.click(within(panel).getByRole('button', { name: /Hyra/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ändra utgift' })
    expect(within(dialog).getByLabelText('Belopp')).toHaveValue('1240,50')
  })

  it('opens and submits even when localStorage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const calls = captureRequest('post', 'expenses', 201, undefined)
    const dialog = await openAddSheet()
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Erik' }))
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '450')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Internet')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('Ta bort asks for confirmation, then DELETEs and closes', async () => {
    const calls = captureRequest('delete', `expenses/${ids.rentErik}`)
    await openMonth()
    const panel = screen.getByRole('tabpanel', { name: 'Utgifter' })
    await userEvent.click(within(panel).getByRole('button', { name: /Hyra/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ändra utgift' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ta bort' }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Ta bort posten?' })
    expect(calls).toEqual([])
    await userEvent.click(within(confirm).getByRole('button', { name: 'Ta bort' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('a 404 on create shows a "Hittades inte." toast, closes and refetches the months list', async () => {
    const listCalls = vi.fn()
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}/months`, () => {
        listCalls()
        return HttpResponse.json(page([monthDec2026]))
      }),
    )
    captureRequest('post', 'expenses', 404)
    const dialog = await openAddSheet()
    const before = listCalls.mock.calls.length
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '450')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Internet')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    expect(await screen.findByText('Hittades inte.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(listCalls.mock.calls.length).toBeGreaterThan(before))
  })

  describe('write access', () => {
    const base = `${API_BASE_URL}/api/households/${household.id}`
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
    const livEntry = (id: string, description: string) => ({
      id,
      monthId: ids.monthDec2026,
      memberId: ids.liv,
      description,
      amount: 300,
      createdAtUtc: '2026-12-01T13:00:00Z',
      updatedAtUtc: null,
    })
    const monthWithLiv = {
      ...monthDec2026,
      participantIds: [ids.erik, ids.anna, ids.liv],
      incomes: [
        ...monthDec2026.incomes,
        livEntry('44444444-4444-4444-8444-444444444443', 'Bidrag'),
      ],
      expenses: [
        ...monthDec2026.expenses,
        livEntry('55555555-5555-4555-8555-555555555554', 'Present'),
      ],
    }

    function mockMembersWithLiv() {
      server.use(
        http.get(`${base}/members`, () =>
          HttpResponse.json(page([ownerMember, partnerMember, liv])),
        ),
      )
    }

    it('as the owner, linked Anna rows are plain rows and Erik rows are buttons', async () => {
      await openMonth()
      const panel = screen.getByRole('tabpanel', { name: 'Utgifter' })
      expect(within(panel).getByRole('button', { name: /Hyra/ })).toBeInTheDocument()
      expect(within(panel).queryByRole('button', { name: /El/ })).toBeNull()
      const row = within(panel).getByText('El')
      expect(within(panel).getAllByText('Anna').length).toBeGreaterThan(0)
      await userEvent.click(row)
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('as the owner, unlinked Liv rows are clickable and Liv is in the picker without Anna', async () => {
      mockHouseholdData({ months: [monthWithLiv] })
      mockMembersWithLiv()
      await openMonth()
      const panel = screen.getByRole('tabpanel', { name: 'Utgifter' })
      expect(within(panel).queryByRole('button', { name: /El/ })).toBeNull()
      await userEvent.click(within(panel).getByRole('button', { name: /Present/ }))
      const edit = await screen.findByRole('dialog', { name: 'Ändra utgift' })
      expect(within(edit).getByRole('radio', { name: 'Liv' })).toBeChecked()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
      const dialog = await screen.findByRole('dialog', { name: 'Ny utgift' })
      const picker = within(dialog).getByRole('radiogroup', { name: 'Vem' })
      expect(within(picker).getByRole('radio', { name: 'Erik' })).toBeInTheDocument()
      expect(within(picker).getByRole('radio', { name: 'Liv' })).toBeInTheDocument()
      expect(within(picker).queryByRole('radio', { name: 'Anna' })).toBeNull()
    })

    it('as a plain member, only Anna is in the picker and other rows are not clickable', async () => {
      mockHouseholdData({ months: [monthWithLiv] })
      mockMembersWithLiv()
      server.use(
        http.get(`${base}`, () =>
          HttpResponse.json({ ...household, role: 'Member', memberId: ids.anna }),
        ),
      )
      await openMonth()
      const expenses = screen.getByRole('tabpanel', { name: 'Utgifter' })
      expect(within(expenses).queryByRole('button', { name: /Hyra/ })).toBeNull()
      expect(within(expenses).queryByRole('button', { name: /Present/ })).toBeNull()
      await userEvent.click(within(expenses).getByText('Hyra'))
      await userEvent.click(within(expenses).getByText('Present'))
      expect(screen.queryByRole('dialog')).toBeNull()
      await userEvent.click(within(expenses).getByRole('button', { name: /El/ }))
      const edit = await screen.findByRole('dialog', { name: 'Ändra utgift' })
      expect(within(edit).getByRole('radio', { name: 'Anna' })).toBeChecked()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      await userEvent.click(screen.getByRole('button', { name: 'Lägg till' }))
      const dialog = await screen.findByRole('dialog', { name: 'Ny utgift' })
      const picker = within(dialog).getByRole('radiogroup', { name: 'Vem' })
      expect(within(picker).getAllByRole('radio')).toHaveLength(1)
      expect(within(picker).getByRole('radio', { name: 'Anna' })).toBeInTheDocument()
      expect(within(picker).queryByRole('radio', { checked: true })).toBeNull()
    })

    it('hides the add button when the caller may write for no participant', async () => {
      mockHouseholdData({ months: [{ ...monthDec2026, participantIds: [ids.erik] }] })
      server.use(
        http.get(`${base}`, () =>
          HttpResponse.json({ ...household, role: 'Member', memberId: ids.anna }),
        ),
      )
      await openMonth()
      expect(screen.queryByRole('button', { name: 'Lägg till' })).toBeNull()
    })

    it('a 403 Entry.NotYourEntry on create shows its Swedish message inline and stays open', async () => {
      captureRequest('post', 'expenses', 403, { status: 403, errorCode: 'Entry.NotYourEntry' })
      const dialog = await openAddSheet()
      await userEvent.type(within(dialog).getByLabelText('Belopp'), '450')
      await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Internet')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Du kan bara ändra dina egna poster och poster för medlemmar utan konto.',
      )
      expect(screen.getByRole('dialog', { name: 'Ny utgift' })).toBeInTheDocument()
    })
  })

  it('a 400 Entry.MemberNotParticipant shows its Swedish message inline and stays open', async () => {
    captureRequest('post', 'expenses', 400, {
      status: 400,
      errorCode: 'Entry.MemberNotParticipant',
    })
    const dialog = await openAddSheet()
    await userEvent.type(within(dialog).getByLabelText('Belopp'), '450')
    await userEvent.type(within(dialog).getByLabelText('Beskrivning'), 'Internet')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lägg till' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Medlemmen deltar inte i den här månaden.',
    )
    expect(screen.getByRole('dialog', { name: 'Ny utgift' })).toBeInTheDocument()
  })
})
