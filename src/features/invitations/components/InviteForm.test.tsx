import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { API_BASE_URL, household, ids } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { InviteForm } from './InviteForm'

const url = `${API_BASE_URL}/api/households/${household.id}/invitations`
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

function renderForm(onDone = vi.fn()) {
  renderWithProviders(
    <InviteForm householdId={household.id} unlinkedMembers={[liv]} onDone={onDone} />,
  )
  return onDone
}

describe('InviteForm', () => {
  it('rejects an invalid email without sending', async () => {
    let called = false
    server.use(
      http.post(url, () => {
        called = true
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    renderForm()
    await userEvent.type(screen.getByLabelText('E-postadress'), 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: 'Skicka inbjudan' }))
    expect(await screen.findByText('Ange en giltig e-postadress')).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('sends only the email when "Ny medlem" is chosen and then tells the owner what to do', async () => {
    let body: unknown
    server.use(
      http.post(url, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          { id: ids.invitation, householdId: household.id, email: 'a@b.se', createdAtUtc: 'x' },
          { status: 201 },
        )
      }),
    )
    const onDone = renderForm()
    await userEvent.type(screen.getByLabelText('E-postadress'), 'a@b.se')
    await userEvent.click(screen.getByRole('button', { name: 'Skicka inbjudan' }))
    expect(await screen.findByText('Be personen logga in med det Google-kontot.')).toBeVisible()
    expect(body).toEqual({ email: 'a@b.se' })
    await userEvent.click(screen.getByRole('button', { name: 'Klar' }))
    expect(onDone).toHaveBeenCalled()
  })

  it('sends memberId when an unlinked member is chosen', async () => {
    let body: unknown
    server.use(
      http.post(url, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          { id: ids.invitation, householdId: household.id, email: 'a@b.se', createdAtUtc: 'x' },
          { status: 201 },
        )
      }),
    )
    renderForm()
    await userEvent.type(screen.getByLabelText('E-postadress'), 'a@b.se')
    await userEvent.selectOptions(screen.getByLabelText('Blir medlem'), 'Liv')
    await userEvent.click(screen.getByRole('button', { name: 'Skicka inbjudan' }))
    await screen.findByText('Be personen logga in med det Google-kontot.')
    expect(body).toEqual({ email: 'a@b.se', memberId: ids.liv })
  })
})
