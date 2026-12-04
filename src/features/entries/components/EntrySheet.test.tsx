import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { API_BASE_URL, household, ids, monthDec2026 } from '@/test/msw/fixtures'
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
