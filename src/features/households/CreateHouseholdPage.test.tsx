import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useParams } from 'react-router-dom'
import { API_BASE_URL, household } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { CreateHouseholdPage } from './CreateHouseholdPage'

function Probe() {
  const { householdId } = useParams()
  return <p>{`/hushall/${householdId}`}</p>
}

const routes = [
  { path: '/nytt-hushall', element: <CreateHouseholdPage /> },
  { path: '/hushall/:householdId', element: <Probe /> },
]

function renderPage() {
  return renderWithProviders(null, { routes, route: '/nytt-hushall' })
}

describe('CreateHouseholdPage', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3))
  })
  afterEach(() => vi.useRealTimers())

  it('creates a household and navigates to its current month', async () => {
    let body: unknown
    server.use(
      http.post(`${API_BASE_URL}/api/households`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(household, { status: 201 })
      }),
    )
    renderPage()
    expect(
      screen.getByRole('heading', { name: 'Du är inte med i något hushåll än' }),
    ).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Namnge ditt hushåll'), '  Hemma ')
    await userEvent.click(screen.getByRole('button', { name: 'Skapa hushåll' }))

    expect(await screen.findByText(`/hushall/${household.id}`)).toBeInTheDocument()
    expect(body).toEqual({ name: 'Hemma', currency: 'SEK' })
    expect(localStorage.getItem('lp.lastHouseholdId')).toBe(household.id)
  })

  it('has a "Valuta" select with SEK preselected and sends the chosen currency', async () => {
    let body: unknown
    server.use(
      http.post(`${API_BASE_URL}/api/households`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(household, { status: 201 })
      }),
    )
    renderPage()
    const select = screen.getByRole('combobox', { name: 'Valuta' })
    expect(select).toHaveTextContent('SEK – svensk krona')
    await userEvent.type(screen.getByLabelText('Namnge ditt hushåll'), 'Hemma')
    await userEvent.click(select)
    await userEvent.click(await screen.findByRole('option', { name: 'EUR – euro' }))
    await userEvent.click(screen.getByRole('button', { name: 'Skapa hushåll' }))

    expect(await screen.findByText(`/hushall/${household.id}`)).toBeInTheDocument()
    expect(body).toEqual({ name: 'Hemma', currency: 'EUR' })
  })

  it('shows "Du har inte blivit inbjuden till något hushåll än." and hides the form on 403 Household.CreationNotAllowed', async () => {
    server.use(
      http.post(`${API_BASE_URL}/api/households`, () =>
        HttpResponse.json(
          { status: 403, errorCode: 'Household.CreationNotAllowed' },
          { status: 403 },
        ),
      ),
    )
    renderPage()
    await userEvent.type(screen.getByLabelText('Namnge ditt hushåll'), 'Hemma')
    await userEvent.click(screen.getByRole('button', { name: 'Skapa hushåll' }))

    expect(
      await screen.findByText('Du har inte blivit inbjuden till något hushåll än.'),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Namnge ditt hushåll')).not.toBeInTheDocument()
  })

  it('shows other errors inline under the form', async () => {
    server.use(
      http.post(`${API_BASE_URL}/api/households`, () =>
        HttpResponse.json({ status: 500 }, { status: 500 }),
      ),
    )
    renderPage()
    await userEvent.type(screen.getByLabelText('Namnge ditt hushåll'), 'Hemma')
    await userEvent.click(screen.getByRole('button', { name: 'Skapa hushåll' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Något gick fel. Försök igen.')
    expect(screen.getByLabelText('Namnge ditt hushåll')).toBeInTheDocument()
  })

  it('requires a name', async () => {
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: 'Skapa hushåll' }))
    expect(await screen.findByText('Ange ett namn')).toBeInTheDocument()
  })

  it('rejects names longer than 200 characters', async () => {
    renderPage()
    await userEvent.click(screen.getByLabelText('Namnge ditt hushåll'))
    await userEvent.paste('a'.repeat(201))
    await userEvent.click(screen.getByRole('button', { name: 'Skapa hushåll' }))
    expect(await screen.findByText('Högst 200 tecken')).toBeInTheDocument()
  })
})
