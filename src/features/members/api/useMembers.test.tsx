import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { API_BASE_URL, ids, ownerMember, partnerMember } from '@/test/msw/fixtures'
import { server } from '@/test/msw/server'
import { renderWithProviders } from '@/test/renderWithProviders'
import { useMembers } from './useMembers'

function Names() {
  const { data } = useMembers(ids.household)
  return <p>{data?.map((m) => m.name).join(',')}</p>
}

describe('useMembers', () => {
  it('requests page 1 with size 100 and returns the items', async () => {
    let search = ''
    server.use(
      http.get(`${API_BASE_URL}/api/households/${ids.household}/members`, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json({
          items: [ownerMember, partnerMember],
          page: 1,
          pageSize: 100,
          totalCount: 2,
          totalPages: 1,
        })
      }),
    )
    renderWithProviders(<Names />)
    expect(await screen.findByText('Erik,Anna')).toBeInTheDocument()
    expect(new URLSearchParams(search).get('page')).toBe('1')
    expect(new URLSearchParams(search).get('pageSize')).toBe('100')
  })
})
