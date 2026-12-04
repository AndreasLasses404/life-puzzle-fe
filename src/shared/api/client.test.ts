import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '@/test/msw/server'
import { unwrap } from './apiError'
import { createApiClient } from './client'

const baseUrl = 'http://api.test'

describe('createApiClient', () => {
  it('sends bearer token from getToken', async () => {
    let authorization: string | null = null
    server.use(
      http.get(`${baseUrl}/api/households`, ({ request }) => {
        authorization = request.headers.get('Authorization')
        return HttpResponse.json({ items: [], page: 1, pageSize: 20, totalCount: 0 })
      }),
    )
    const client = createApiClient({
      baseUrl,
      getToken: () => Promise.resolve('tok-123'),
      onUnauthorized: vi.fn(),
    })

    await client.GET('/api/households')

    expect(authorization).toBe('Bearer tok-123')
  })

  it('omits Authorization when there is no token', async () => {
    let authorization: string | null = 'unset'
    server.use(
      http.get(`${baseUrl}/api/households`, ({ request }) => {
        authorization = request.headers.get('Authorization')
        return HttpResponse.json({ items: [] })
      }),
    )
    const client = createApiClient({
      baseUrl,
      getToken: () => Promise.resolve(null),
      onUnauthorized: vi.fn(),
    })

    await client.GET('/api/households')

    expect(authorization).toBeNull()
  })

  it('calls onUnauthorized once on 401 and does not retry', async () => {
    let calls = 0
    server.use(
      http.get(`${baseUrl}/api/households`, () => {
        calls += 1
        return new HttpResponse(null, { status: 401 })
      }),
    )
    const onUnauthorized = vi.fn()
    const client = createApiClient({
      baseUrl,
      getToken: () => Promise.resolve('t'),
      onUnauthorized,
    })

    const result = await client.GET('/api/households')

    expect(result.response.status).toBe(401)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(calls).toBe(1)
  })

  it('surfaces a 409 problem+json body through GET and unwrap', async () => {
    server.use(
      http.get(`${baseUrl}/api/households`, () =>
        HttpResponse.json(
          { status: 409, title: 'Conflict', errorCode: 'Month.AlreadyExists' },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    )
    const client = createApiClient({
      baseUrl,
      getToken: () => Promise.resolve('t'),
      onUnauthorized: vi.fn(),
    })

    const result = await client.GET('/api/households')

    expect(() => unwrap(result)).toThrowError(
      expect.objectContaining({ status: 409, errorCode: 'Month.AlreadyExists' }),
    )
  })
})
