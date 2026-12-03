import createClient, { type Client, type Middleware } from 'openapi-fetch'
import type { paths } from './schema'

export type ApiClient = Client<paths>

export interface ApiClientOptions {
  baseUrl: string
  getToken: () => Promise<string | null>
  onUnauthorized: () => void
}

export function createApiClient({
  baseUrl,
  getToken,
  onUnauthorized,
}: ApiClientOptions): ApiClient {
  const middleware: Middleware = {
    async onRequest({ request }) {
      const token = await getToken()
      if (token) request.headers.set('Authorization', `Bearer ${token}`)
      return request
    },
    onResponse({ response }) {
      if (response.status === 401) onUnauthorized()
      return response
    },
  }
  const client = createClient<paths>({ baseUrl })
  client.use(middleware)
  return client
}
