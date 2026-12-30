import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/app/router'
import { API_BASE_URL, household, ids, monthDec2026 } from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const monthUrl = `${API_BASE_URL}/api/households/${household.id}/months/${ids.monthDec2026}`

async function openSheet() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
  })
  await screen.findByRole('heading', { name: 'Matkonto' })
  await userEvent.click(screen.getByRole('button', { name: 'Fler val för månaden' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Deltagare…' }))
  return screen.findByRole('dialog', { name: 'Matbudget och deltagare' })
}

function capturePut(status = 200, body?: unknown) {
  const calls: unknown[] = []
  server.use(
    http.put(monthUrl, async ({ request }) => {
      calls.push(await request.json())
      return status >= 400
        ? HttpResponse.json(body ?? { status }, { status })
        : new HttpResponse(null, { status })
    }),
  )
  return calls
}

describe('FoodBudgetSheet', () => {
  beforeEach(() => {
    mockHouseholdData({ months: [monthDec2026] })
  })

  it('pre-fills 8 000 and ticks current participants', async () => {
    const dialog = await openSheet()
    expect(within(dialog).getByLabelText('Matbudget')).toHaveValue('8000')
    expect(within(dialog).getByRole('checkbox', { name: 'Erik' })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: 'Anna' })).toBeChecked()
  })

  it('saving PUTs { foodBudget: 9000, participantIds } and closes', async () => {
    const calls = capturePut()
    const dialog = await openSheet()
    const input = within(dialog).getByLabelText('Matbudget')
    await userEvent.clear(input)
    await userEvent.type(input, '9000')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    await waitFor(() =>
      expect(calls).toEqual([{ foodBudget: 9000, participantIds: [ids.erik, ids.anna] }]),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('a 404 closes the sheet, toasts "Hittades inte." and refetches the months list', async () => {
    const listCalls = vi.fn()
    server.use(
      http.get(`${API_BASE_URL}/api/households/${household.id}/months`, () => {
        listCalls()
        return HttpResponse.json(page([monthDec2026]))
      }),
    )
    capturePut(404)
    const dialog = await openSheet()
    const before = listCalls.mock.calls.length
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    expect(await screen.findByText('Hittades inte.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(listCalls.mock.calls.length).toBeGreaterThan(before))
  })

  it('409 Month.ParticipantHasEntries shows its message inline and keeps the sheet open', async () => {
    capturePut(409, { status: 409, errorCode: 'Month.ParticipantHasEntries' })
    const dialog = await openSheet()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Anna' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Någon du tog bort har inkomster eller utgifter den här månaden.',
    )
    expect(screen.getByRole('dialog', { name: 'Matbudget och deltagare' })).toBeInTheDocument()
  })

  it('unticking everyone shows "Minst en deltagare" and does not PUT', async () => {
    const calls = capturePut()
    const dialog = await openSheet()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Erik' }))
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Anna' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    expect(await within(dialog).findByText('Minst en deltagare')).toBeInTheDocument()
    expect(calls).toEqual([])
  })
})
