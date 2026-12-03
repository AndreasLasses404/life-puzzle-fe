import { useQuery } from '@tanstack/react-query'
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
})
