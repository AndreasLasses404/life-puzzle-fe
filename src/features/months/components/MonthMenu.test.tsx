import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { appRoutes } from '@/app/router'
import {
  API_BASE_URL,
  household,
  ids,
  monthDec2026,
  monthDec2026Settled,
} from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

const monthsUrl = `${API_BASE_URL}/api/households/${household.id}/months`

async function openConfirm() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
  })
  await screen.findByRole('heading', { name: 'Matkonto' })
  await userEvent.click(screen.getByRole('button', { name: 'Fler val för månaden' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Ta bort månad' }))
  return screen.findByRole('alertdialog', { name: 'Ta bort månad?' })
}

async function openMenu() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/ekonomi/manad/2026-12`,
  })
  await screen.findByRole('heading', { name: 'Matkonto' })
  await userEvent.click(screen.getByRole('button', { name: 'Fler val för månaden' }))
}

function captureStatus() {
  const bodies: unknown[] = []
  server.use(
    http.put(`${monthsUrl}/:monthId/status`, async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json(monthDec2026)
    }),
  )
  return bodies
}

describe('MonthMenu', () => {
  beforeEach(() => {
    mockHouseholdData({ months: [monthDec2026] })
  })

  it('confirming "Markera som avräknad" sends { status: "Settled" }', async () => {
    const bodies = captureStatus()
    await openMenu()
    expect(screen.getByRole('menuitem', { name: 'Ta bort månad' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Deltagare…' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Öppna igen' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Markera som avräknad' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Markera som avräknad?' })
    expect(bodies).toEqual([])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Markera som avräknad' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'Settled' }]))
  })

  it('cancelling "Markera som avräknad" sends nothing', async () => {
    const bodies = captureStatus()
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Markera som avräknad' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Markera som avräknad?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Avbryt' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(bodies).toEqual([])
  })

  it('"Deltagare…" opens the food budget and participants sheet', async () => {
    await openMenu()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Deltagare…' }))
    expect(
      await screen.findByRole('dialog', { name: 'Matbudget och deltagare' }),
    ).toBeInTheDocument()
  })

  it('offers "Markera som avräknad" for a New month too', async () => {
    mockHouseholdData({ months: [{ ...monthDec2026, status: 'New' }] })
    await openMenu()
    expect(
      await screen.findByRole('menuitem', { name: 'Markera som avräknad' }),
    ).toBeInTheDocument()
  })

  it('on a settled month "Öppna igen" sends { status: "Open" } without a dialog', async () => {
    mockHouseholdData({ months: [monthDec2026Settled] })
    const bodies = captureStatus()
    await openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Markera som avräknad' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Ta bort månad' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Deltagare…' })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Öppna igen' }))
    await waitFor(() => expect(bodies).toEqual([{ status: 'Open' }]))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('confirming DELETEs the month and the page then shows "december 2026 finns inte än"', async () => {
    const deleted: string[] = []
    server.use(
      http.delete(`${monthsUrl}/:monthId`, ({ params }) => {
        deleted.push(String(params.monthId))
        server.use(http.get(monthsUrl, () => HttpResponse.json(page([]))))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const dialog = await openConfirm()
    expect(dialog).toHaveTextContent('Alla inkomster och utgifter i december 2026 tas bort.')
    await userEvent.click(screen.getByRole('button', { name: 'Ta bort' }))
    expect(await screen.findByText('december 2026 finns inte än')).toBeInTheDocument()
    expect(deleted).toEqual([ids.monthDec2026])
    expect(screen.queryByRole('button', { name: 'Fler val för månaden' })).not.toBeInTheDocument()
  })

  it('cancelling sends nothing', async () => {
    const deleted: string[] = []
    server.use(
      http.delete(`${monthsUrl}/:monthId`, ({ params }) => {
        deleted.push(String(params.monthId))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    await openConfirm()
    await userEvent.click(screen.getByRole('button', { name: 'Avbryt' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(deleted).toEqual([])
    expect(screen.getByRole('heading', { name: 'Matkonto' })).toBeInTheDocument()
  })
})
