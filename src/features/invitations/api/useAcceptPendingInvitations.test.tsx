import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@/app/queryClient'
import { ApiProvider } from '@/shared/api/ApiProvider'
import { FakeAuthProvider } from '@/test/FakeAuthProvider'
import { API_BASE_URL } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { useAcceptPendingInvitations } from './useAcceptPendingInvitations'

const inv = (n: number) => ({
  id: `77777777-7777-4777-8777-77777777777${n}`,
  householdId: '11111111-1111-4111-8111-111111111111',
  householdName: 'Hemma',
  createdAtUtc: '2026-12-01T08:00:00Z',
})

function Probe() {
  const { done } = useAcceptPendingInvitations()
  return <p>{done ? 'done' : 'working'}</p>
}

function Host() {
  const [shown, setShown] = useState(true)
  return (
    <>
      <button onClick={() => setShown((v) => !v)}>toggle</button>
      {shown && <Probe />}
    </>
  )
}

describe('useAcceptPendingInvitations', () => {
  it('accepts invitations sequentially, once per signed-in user, even across remounts', async () => {
    const accepted: string[] = []
    let listCalls = 0
    let listQuery = ''
    server.use(
      http.get(`${API_BASE_URL}/api/me/invitations`, ({ request }) => {
        listCalls++
        listQuery = new URL(request.url).search
        return HttpResponse.json({
          items: [inv(1), inv(2)],
          page: 1,
          pageSize: 2,
          totalCount: 2,
          totalPages: 1,
        })
      }),
      http.post(`${API_BASE_URL}/api/me/invitations/:id/acceptance`, ({ params }) => {
        accepted.push(String(params.id))
        return new HttpResponse(null, { status: 204 })
      }),
    )
    render(
      <QueryClientProvider client={createQueryClient({ queryRetry: 0 })}>
        <FakeAuthProvider overrides={{}}>
          <ApiProvider baseUrl={API_BASE_URL}>
            <Host />
          </ApiProvider>
        </FakeAuthProvider>
      </QueryClientProvider>,
    )

    expect(screen.getByText('working')).toBeInTheDocument()
    expect(await screen.findByText('done')).toBeInTheDocument()
    expect(accepted).toEqual([inv(1).id, inv(2).id])

    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    await userEvent.click(screen.getByRole('button', { name: 'toggle' }))
    await waitFor(() => expect(screen.getByText('done')).toBeInTheDocument())
    expect(listCalls).toBe(1)
    expect(listQuery).toBe('?page=1&pageSize=100')
  })
})
