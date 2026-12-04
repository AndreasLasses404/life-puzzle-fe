import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { RequireAuth } from './RequireAuth'

const routes = [
  { path: '/logga-in', element: <h1>Logga in-sidan</h1> },
  { element: <RequireAuth />, children: [{ path: '/', element: <h1>Skyddat</h1> }] },
]

describe('RequireAuth', () => {
  it('redirects signed-out users to /logga-in', () => {
    renderWithProviders(null, { auth: { status: 'signedOut' }, routes })
    expect(screen.getByRole('heading', { name: 'Logga in-sidan' })).toBeInTheDocument()
    expect(screen.queryByText('Skyddat')).not.toBeInTheDocument()
  })

  it('shows nothing but a spinner while status is loading', () => {
    renderWithProviders(null, { auth: { status: 'loading' }, routes })
    expect(screen.getByRole('status', { name: 'Laddar' })).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('renders the protected route when signed in', () => {
    renderWithProviders(null, { routes })
    expect(screen.getByRole('heading', { name: 'Skyddat' })).toBeInTheDocument()
  })
})
