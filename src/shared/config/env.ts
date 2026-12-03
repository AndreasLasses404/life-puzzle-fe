import { z } from 'zod'

const requiredString = z.string().min(1)

const rawEnvSchema = z.object({
  VITE_API_BASE_URL: z.url(),
  VITE_FIREBASE_API_KEY: requiredString,
  VITE_FIREBASE_AUTH_DOMAIN: requiredString,
  VITE_FIREBASE_PROJECT_ID: requiredString,
  VITE_FIREBASE_APP_ID: requiredString,
})

export interface Env {
  apiBaseUrl: string
  firebase: { apiKey: string; authDomain: string; projectId: string; appId: string }
}

export function parseEnv(raw: Record<string, unknown>): Env {
  const result = rawEnvSchema.safeParse(raw)
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const key = String(issue.path[0] ?? '')
      return raw[key] === undefined ? `${key} (missing)` : `${key} (${issue.message})`
    })
    throw new Error(`Invalid environment configuration: ${problems.join(', ')}`)
  }
  const v = result.data
  return {
    apiBaseUrl: v.VITE_API_BASE_URL.replace(/\/+$/, ''),
    firebase: {
      apiKey: v.VITE_FIREBASE_API_KEY,
      authDomain: v.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: v.VITE_FIREBASE_PROJECT_ID,
      appId: v.VITE_FIREBASE_APP_ID,
    },
  }
}

export const env: Env = parseEnv(import.meta.env)
