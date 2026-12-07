import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { appRoutes } from '@/app/router'
import {
  API_BASE_URL,
  childMember,
  household,
  ids,
  ownerMember,
  partnerMember,
} from '@/test/msw/fixtures'
import { mockHouseholdData, page } from '@/test/msw/layoutHandlers'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'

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
const invitation = {
  id: ids.invitation,
  householdId: household.id,
  email: 'friend@gmail.com',
  memberId: null,
  createdAtUtc: '2026-11-02T08:00:00Z',
}

function mockMembers(members: unknown[]) {
  server.use(http.get(`${base}/members`, () => HttpResponse.json(page(members))))
}
function mockInvitations(items: unknown[]) {
  server.use(http.get(`${base}/invitations`, () => HttpResponse.json(page(items))))
}
function renderSettings() {
  renderWithProviders(null, {
    routes: appRoutes,
    route: `/hushall/${household.id}/installningar`,
  })
}

describe('SettingsPage', () => {
  beforeEach(() => {
    mockHouseholdData()
    mockMembers([ownerMember, partnerMember, liv])
    mockInvitations([invitation])
  })

  it('has the page heading and the account card first', async () => {
    renderSettings()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Inställningar' }),
    ).toBeInTheDocument()
    const signOut = screen.getByRole('button', { name: 'Logga ut' })
    const rename = await screen.findByRole('button', { name: 'Byt namn på hushållet' })
    expect(signOut.compareDocumentPosition(rename) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: household.name })).toBeInTheDocument()
  })

  it('member sees members with role and sign-in status but no action buttons and no invitations section, and no invitations request is made', async () => {
    let invitationRequests = 0
    server.use(
      http.get(`${base}`, () => HttpResponse.json({ ...household, role: 'Member' })),
      http.get(`${base}/invitations`, () => {
        invitationRequests++
        return HttpResponse.json({ status: 403 }, { status: 403 })
      }),
    )
    renderSettings()
    const list = await screen.findByRole('list', { name: 'Medlemmar' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(within(rows[0]!).getByText('Erik')).toBeInTheDocument()
    expect(within(rows[0]!).getByText('ägare')).toBeInTheDocument()
    expect(within(rows[0]!).getByText('inloggad')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('Liv')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('ej inloggad')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Medlemmar' })).toBeInTheDocument()
    // Only the account card (sign out) has buttons for a member; no management actions.
    const account = screen.getByRole('region', { name: 'Konto' })
    const actions = within(screen.getByRole('main'))
      .queryAllByRole('button')
      .filter((b) => !account.contains(b))
    expect(actions).toEqual([])
    expect(screen.queryByRole('heading', { name: 'Väntande inbjudningar' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Farozon' })).toBeNull()
    expect(invitationRequests).toBe(0)
  })

  it('owner adds a member (POST …/members) and it appears', async () => {
    let body: unknown
    server.use(
      http.post(`${base}/members`, async ({ request }) => {
        body = await request.json()
        mockMembers([
          ownerMember,
          partnerMember,
          liv,
          { ...liv, id: ids.monthDec2026, name: 'Sam' },
        ])
        return HttpResponse.json({ ...liv, name: 'Sam' }, { status: 201 })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Lägg till medlem' }))
    await userEvent.type(await screen.findByLabelText('Namn'), 'Sam')
    await userEvent.click(screen.getByRole('button', { name: 'Spara' }))
    expect(
      within(await screen.findByRole('list', { name: 'Medlemmar' })).getByText('Sam'),
    ).toBeInTheDocument()
    expect(body).toEqual({ name: 'Sam', kind: 'Adult' })
  })

  it('owner adds a Barn member: Vuxen is preselected and POST includes kind Child', async () => {
    let body: unknown
    server.use(
      http.post(`${base}/members`, async ({ request }) => {
        body = await request.json()
        mockMembers([ownerMember, partnerMember, liv, { ...childMember, name: 'Mio' }])
        return HttpResponse.json({ ...childMember, name: 'Mio' }, { status: 201 })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Lägg till medlem' }))
    expect(await screen.findByRole('radio', { name: 'Vuxen' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Barn' })).not.toBeChecked()
    await userEvent.type(screen.getByLabelText('Namn'), 'Mio')
    await userEvent.click(screen.getByRole('radio', { name: 'Barn' }))
    await userEvent.click(screen.getByRole('button', { name: 'Spara' }))
    const list = await screen.findByRole('list', { name: 'Medlemmar' })
    await waitFor(() =>
      expect(within(within(list).getByText('Mio').closest('li')!).getByText('barn')).toBeVisible(),
    )
    expect(body).toEqual({ name: 'Mio', kind: 'Child' })
  })

  it('shows a barn badge for child members only, also to non-owners', async () => {
    mockMembers([ownerMember, partnerMember, childMember])
    server.use(http.get(`${base}`, () => HttpResponse.json({ ...household, role: 'Member' })))
    renderSettings()
    const rows = within(await screen.findByRole('list', { name: 'Medlemmar' })).getAllByRole(
      'listitem',
    )
    expect(within(rows[0]!).queryByText('barn')).toBeNull()
    expect(within(rows[1]!).queryByText('barn')).toBeNull()
    expect(within(rows[2]!).getByText('barn')).toBeInTheDocument()
    expect(within(rows[2]!).queryByRole('button')).toBeNull()
  })

  it('owner edits a member: sheet is prefilled and PUT sends name and kind', async () => {
    let body: unknown
    server.use(
      http.put(`${base}/members/${ids.liv}`, async ({ request }) => {
        body = await request.json()
        mockMembers([ownerMember, partnerMember, { ...liv, kind: 'Child' }])
        return HttpResponse.json({ ...liv, kind: 'Child' })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Redigera Liv' }))
    expect(await screen.findByLabelText('Namn')).toHaveValue('Liv')
    expect(screen.getByRole('radio', { name: 'Vuxen' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Barn' }))
    await userEvent.click(screen.getByRole('button', { name: 'Spara' }))
    await waitFor(() => expect(body).toEqual({ name: 'Liv', kind: 'Child' }))
    const list = screen.getByRole('list', { name: 'Medlemmar' })
    expect(
      await within(within(list).getByText('Liv').closest('li')!).findByText('barn'),
    ).toBeInTheDocument()
  })

  it('editing a child prefills Barn', async () => {
    mockMembers([ownerMember, partnerMember, childMember])
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Redigera Mio' }))
    expect(await screen.findByRole('radio', { name: 'Barn' })).toBeChecked()
  })

  it('editing the owner disables Barn and shows the hint', async () => {
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Redigera Erik' }))
    expect(await screen.findByRole('radio', { name: 'Barn' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Vuxen' })).toBeEnabled()
    expect(screen.getByText('Ägaren måste vara vuxen')).toBeInTheDocument()
  })

  it('shows API errors inside the member sheet and keeps it open', async () => {
    server.use(
      http.put(`${base}/members/${ids.erik}`, () =>
        HttpResponse.json(
          { status: 409, errorCode: 'Member.IsOwner', title: 'x' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Redigera Erik' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Spara' }))
    expect(
      await screen.findByText(
        'Det går inte att göra så med hushållets ägare (ägaren kan inte tas bort eller markeras som barn).',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Namn')).toBeInTheDocument()
  })

  it('owner deleting a member in a month shows "Medlemmen finns med i en månad och kan inte tas bort."', async () => {
    server.use(
      http.delete(`${base}/members/${ids.liv}`, () =>
        HttpResponse.json(
          { status: 409, errorCode: 'Member.InUse', title: 'x' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Ta bort Liv' }))
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ta bort' }),
    )
    expect(
      await screen.findByText('Medlemmen finns med i en månad och kan inte tas bort.'),
    ).toBeInTheDocument()
  })

  it('owner unlinks a linked member after confirming (DELETE …/user-link)', async () => {
    const calls: string[] = []
    server.use(
      http.delete(`${base}/members/${ids.anna}/user-link`, () => {
        calls.push('unlink')
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Koppla bort Anna' }))
    expect(calls).toEqual([])
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Koppla bort' }),
    )
    await waitFor(() => expect(calls).toEqual(['unlink']))
  })

  it('owner invites friend@gmail.com as unlinked member Liv → POST { email, memberId }; 409 shows its message', async () => {
    const bodies: unknown[] = []
    server.use(
      http.post(`${base}/invitations`, async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json(
          { status: 409, errorCode: 'Invitation.AlreadyExists', title: 'x' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        )
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Bjud in Liv…' }))
    await userEvent.type(await screen.findByLabelText('E-postadress'), 'friend@gmail.com')
    expect(screen.getByLabelText('Blir medlem')).toHaveValue(ids.liv)
    await userEvent.click(screen.getByRole('button', { name: 'Skicka inbjudan' }))
    expect(
      await screen.findByText('Den här e-postadressen har redan en väntande inbjudan.'),
    ).toBeInTheDocument()
    expect(bodies).toEqual([{ email: 'friend@gmail.com', memberId: ids.liv }])
  })

  it('shows a retryable error instead of "Inga väntande inbjudningar" when invitations fail', async () => {
    server.use(
      http.get(`${base}/invitations`, () => HttpResponse.json({ status: 500 }, { status: 500 })),
    )
    renderSettings()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('Inga väntande inbjudningar')).not.toBeInTheDocument()
    mockInvitations([invitation])
    await userEvent.click(screen.getByRole('button', { name: 'Försök igen' }))
    expect(await screen.findByText('friend@gmail.com')).toBeInTheDocument()
  })

  it('owner revokes a pending invitation', async () => {
    const calls: string[] = []
    server.use(
      http.delete(`${base}/invitations/${ids.invitation}`, () => {
        calls.push('revoked')
        mockInvitations([])
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderSettings()
    await screen.findByText('friend@gmail.com')
    await userEvent.click(
      screen.getByRole('button', { name: 'Återkalla inbjudan till friend@gmail.com' }),
    )
    await waitFor(() => expect(screen.queryByText('friend@gmail.com')).toBeNull())
    expect(calls).toEqual(['revoked'])
  })

  it('owner renames the household (PUT) and the header updates', async () => {
    let body: unknown
    server.use(
      http.put(base, async ({ request }) => {
        body = await request.json()
        server.use(http.get(base, () => HttpResponse.json({ ...household, name: 'Nya hemmet' })))
        return HttpResponse.json({ ...household, name: 'Nya hemmet' })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Byt namn på hushållet' }))
    const input = await screen.findByLabelText('Namn')
    await userEvent.clear(input)
    await userEvent.type(input, 'Nya hemmet')
    await userEvent.click(screen.getByRole('button', { name: 'Spara' }))
    expect(await screen.findByRole('heading', { name: 'Nya hemmet' })).toBeInTheDocument()
    expect(body).toEqual({ name: 'Nya hemmet' })
  })

  it('owner sees the current currency in a "Valuta" select with the four options', async () => {
    renderSettings()
    const select = await screen.findByRole('combobox', { name: 'Valuta' })
    expect(select).toHaveTextContent('SEK – svensk krona')
    await userEvent.click(select)
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual([
      'SEK – svensk krona',
      'NOK – norsk krone',
      'DKK – dansk krone',
      'EUR – euro',
    ])
  })

  it('shows an unknown household currency as an extra option labelled with its code', async () => {
    server.use(http.get(base, () => HttpResponse.json({ ...household, currency: 'GBP' })))
    renderSettings()
    const select = await screen.findByRole('combobox', { name: 'Valuta' })
    expect(select).toHaveTextContent('GBP')
    await userEvent.click(select)
    const options = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(options).toEqual([
      'SEK – svensk krona',
      'NOK – norsk krone',
      'DKK – dansk krone',
      'EUR – euro',
      'GBP',
    ])
  })

  it('owner changes the currency (PUT { name, currency }) and the new currency is shown', async () => {
    let body: unknown
    server.use(
      http.put(base, async ({ request }) => {
        body = await request.json()
        server.use(http.get(base, () => HttpResponse.json({ ...household, currency: 'EUR' })))
        return HttpResponse.json({ ...household, currency: 'EUR' })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('combobox', { name: 'Valuta' }))
    await userEvent.click(await screen.findByRole('option', { name: 'EUR – euro' }))
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Valuta' })).toHaveTextContent('EUR – euro'),
    )
    expect(body).toEqual({ name: household.name, currency: 'EUR' })
  })

  it('shows the error and the saved currency again when changing the currency fails', async () => {
    server.use(http.put(base, () => HttpResponse.json({ status: 500 }, { status: 500 })))
    renderSettings()
    await userEvent.click(await screen.findByRole('combobox', { name: 'Valuta' }))
    await userEvent.click(await screen.findByRole('option', { name: 'NOK – norsk krone' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    expect(screen.getByRole('combobox', { name: 'Valuta' })).toHaveTextContent('SEK – svensk krona')
  })

  it('member sees the currency as text and has no currency control', async () => {
    server.use(http.get(base, () => HttpResponse.json({ ...household, role: 'Member' })))
    renderSettings()
    await screen.findByRole('list', { name: 'Medlemmar' })
    expect(screen.getByText('Valuta')).toBeInTheDocument()
    expect(screen.getByText('SEK')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Valuta' })).toBeNull()
  })

  it('delete household requires typing the name, then DELETEs and navigates to /', async () => {
    const calls: string[] = []
    server.use(
      http.delete(base, () => {
        calls.push('deleted')
        server.use(http.get(`${API_BASE_URL}/api/households`, () => HttpResponse.json(page([]))))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderSettings()
    await userEvent.click(await screen.findByRole('button', { name: 'Ta bort hushåll' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Ta bort hushåll?' })
    const confirm = within(dialog).getByRole('button', { name: 'Ta bort hushåll' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText('Hushållets namn'), 'Hemma')
    expect(confirm).toBeEnabled()
    await userEvent.click(confirm)
    await waitFor(() => expect(calls).toEqual(['deleted']))
    expect(
      await screen.findByRole('heading', { name: 'Du är inte med i något hushåll än' }),
    ).toBeInTheDocument()
  })
})
