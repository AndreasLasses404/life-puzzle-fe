import { describe, expect, it } from 'vitest'
import { ApiError, unwrap } from './apiError'

describe('unwrap', () => {
  it('returns data on success', () => {
    expect(unwrap({ data: { a: 1 }, response: new Response(null, { status: 200 }) })).toEqual({
      a: 1,
    })
  })

  it('returns undefined for 204', () => {
    expect(unwrap({ response: new Response(null, { status: 204 }) })).toBeUndefined()
  })

  it('throws ApiError with status 409 and errorCode "Month.AlreadyExists"', () => {
    const error = {
      status: 409,
      title: 'Conflict',
      detail: 'The household already has a month 2026-12.',
      errorCode: 'Month.AlreadyExists',
    }
    const run = () => unwrap({ error, response: new Response(null, { status: 409 }) })

    expect(run).toThrow(ApiError)
    try {
      run()
    } catch (e) {
      const apiError = e as ApiError
      expect(apiError.status).toBe(409)
      expect(apiError.errorCode).toBe('Month.AlreadyExists')
      expect(apiError.title).toBe('Conflict')
      expect(apiError.detail).toBe('The household already has a month 2026-12.')
    }
  })

  it('maps validation problem "errors" to fieldErrors', () => {
    const error = { status: 400, title: 'Validation', errors: { Amount: ['Must be positive'] } }
    try {
      unwrap({ error, response: new Response(null, { status: 400 }) })
      expect.unreachable()
    } catch (e) {
      expect((e as ApiError).fieldErrors).toEqual({ Amount: ['Must be positive'] })
    }
  })

  it('falls back to the response status when the body is not a problem document', () => {
    try {
      unwrap({ error: 'oops', response: new Response(null, { status: 502 }) })
      expect.unreachable()
    } catch (e) {
      expect((e as ApiError).status).toBe(502)
      expect((e as ApiError).errorCode).toBeUndefined()
    }
  })
})
