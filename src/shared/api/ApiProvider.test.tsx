import { useQuery, useQueryClient } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { useAuth } from '@/shared/auth/useAuth'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { RequireAuth } from '@/app/RequireAuth'
import { SignInPage } from '@/features/auth/SignInPage'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { server } from '@/test/msw/server'
import { API_BASE_URL } from '@/test/msw/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'

function Probe() {
  const api = useApi()
  const { data } = useQuery({
    queryKey: ['households'],
    queryFn: async () => unwrap(await api.GET('/api/households')),
  })
  return <p>{data ? 'laddad' : 'väntar'}</p>
}

function TwoProbes() {
  return (
    <>
      <Probe />
      <SecondProbe />
    </>
  )
}

function SecondProbe() {
  const api = useApi()
  useQuery({
    queryKey: ['households', 'again'],
    queryFn: async () => unwrap(await api.GET('/api/households')),
  })
  return null
}

function CacheProbe() {
  const queryClient = useQueryClient()
  const { signOut, signIn } = useAuth()
  const [cached, setCached] = useState('?')
  return (
    <>
      <button onClick={() => queryClient.setQueryData(['households'], ['user A data'])}>
        fyll
      </button>
      <button onClick={() => void signOut()}>ut</button>
      <button onClick={() => void signIn()}>in</button>
      <button
        onClick={() => setCached(String(queryClient.getQueryData(['households']) !== undefined))}
      >
        läs
      </button>
      <p>cache: {cached}</p>
    </>
  )
}

const routes = [
  { path: '/logga-in', element: <SignInPage /> },
  { element: <RequireAuth />, children: [{ path: '/', element: <TwoProbes /> }] },
]

describe('ApiProvider', () => {
  it('sends the bearer token', async () => {
    let authorization: string | null = null
    server.use(
      http.get(`${API_BASE_URL}/api/households`, ({ request }) => {
        authorization = request.headers.get('Authorization')
        return HttpResponse.json([])
      }),
    )
    renderWithProviders(null, { routes })
    expect(await screen.findByText('laddad')).toBeInTheDocument()
    expect(authorization).toBe('Bearer test-token')
  })

  it('signs out and redirects to /logga-in when the API returns 401', async () => {
    server.use(
      http.get(`${API_BASE_URL}/api/households`, () =>
        HttpResponse.json({ status: 401, title: 'Unauthorized' }, { status: 401 }),
      ),
    )
    const signOut = vi.fn().mockResolvedValue(undefined)
    renderWithProviders(null, { auth: { signOut }, routes })

    expect(await screen.findByRole('heading', { name: 'Life Puzzle' })).toBeInTheDocument()
    await waitFor(() => expect(signOut).toHaveBeenCalled())
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('clears cached data on sign-out so the next user never sees it', async () => {
    renderWithProviders(null, { routes: [{ path: '/', element: <CacheProbe /> }] })

    await userEvent.click(screen.getByRole('button', { name: 'fyll' }))
    await userEvent.click(screen.getByRole('button', { name: 'läs' }))
    expect(screen.getByText('cache: true')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'ut' }))
    await userEvent.click(screen.getByRole('button', { name: 'in' }))
    await userEvent.click(screen.getByRole('button', { name: 'läs' }))
    expect(screen.getByText('cache: false')).toBeInTheDocument()
  })
})
