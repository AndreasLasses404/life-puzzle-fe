import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SignInPage } from './SignInPage'

const routes = [
  { path: '/logga-in', element: <SignInPage /> },
  { path: '/', element: <h1>Hem</h1> },
]

describe('SignInPage', () => {
  it('shows the app name and calls signIn when "Logga in med Google" is clicked', async () => {
    const signIn = vi.fn().mockResolvedValue(undefined)
    renderWithProviders(null, { auth: { status: 'signedOut', signIn }, routes, route: '/logga-in' })

    expect(screen.getByRole('heading', { name: 'Life Puzzle' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Logga in med Google' }))

    expect(signIn).toHaveBeenCalledTimes(1)
  })

  it('redirects to / once signed in', async () => {
    renderWithProviders(null, { auth: { status: 'signedOut' }, routes, route: '/logga-in' })
    await userEvent.click(screen.getByRole('button', { name: 'Logga in med Google' }))
    expect(await screen.findByRole('heading', { name: 'Hem' })).toBeInTheDocument()
  })

  it('redirects immediately when already signed in', () => {
    renderWithProviders(null, { routes, route: '/logga-in' })
    expect(screen.getByRole('heading', { name: 'Hem' })).toBeInTheDocument()
  })

  it('shows an error when sign-in fails', async () => {
    const signIn = vi.fn().mockRejectedValue(new Error('boom'))
    renderWithProviders(null, { auth: { status: 'signedOut', signIn }, routes, route: '/logga-in' })
    await userEvent.click(screen.getByRole('button', { name: 'Logga in med Google' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Inloggningen misslyckades')
  })
})
