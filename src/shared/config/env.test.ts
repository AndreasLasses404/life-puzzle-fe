import { describe, expect, it } from 'vitest'
import { parseEnv } from './env'

const valid = {
  VITE_API_BASE_URL: 'http://localhost:5212',
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'example.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'project',
  VITE_FIREBASE_APP_ID: 'app-id',
}

describe('parseEnv', () => {
  it('returns typed config when all VITE_ keys are present', () => {
    const env = parseEnv(valid)

    expect(env.apiBaseUrl).toBe('http://localhost:5212')
    expect(env.firebase).toEqual({
      apiKey: 'key',
      authDomain: 'example.firebaseapp.com',
      projectId: 'project',
      appId: 'app-id',
    })
  })

  it('strips a trailing slash from apiBaseUrl', () => {
    expect(parseEnv({ ...valid, VITE_API_BASE_URL: 'http://localhost:5212/' }).apiBaseUrl).toBe(
      'http://localhost:5212',
    )
  })

  it('throws naming every missing key', () => {
    expect(() => parseEnv({})).toThrowError(/VITE_API_BASE_URL[\s\S]*VITE_FIREBASE_API_KEY/)
    expect(() => parseEnv({})).toThrowError(/VITE_FIREBASE_APP_ID/)
  })

  it('rejects an apiBaseUrl that is not a URL', () => {
    expect(() => parseEnv({ ...valid, VITE_API_BASE_URL: 'not a url' })).toThrowError(
      /VITE_API_BASE_URL/,
    )
  })
})
