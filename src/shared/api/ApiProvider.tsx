import { useEffect, useMemo, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { env } from '@/shared/config/env'
import { useAuth } from '@/shared/auth/useAuth'
import { createApiClient } from './client'
import { createOnce } from './createOnce'
import { ApiContext } from './useApi'

function ApiClientProvider({ children, baseUrl }: { children: ReactNode; baseUrl: string }) {
  const { getIdToken, signOut } = useAuth()
  const client = useMemo(
    () =>
      createApiClient({
        baseUrl,
        getToken: getIdToken,
        // Concurrent 401s must trigger a single sign-out.
        onUnauthorized: createOnce(() => {
          signOut().catch((error: unknown) => console.warn('Sign-out failed', error))
        }),
      }),
    [baseUrl, getIdToken, signOut],
  )
  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>
}

export function ApiProvider({
  children,
  baseUrl = env.apiBaseUrl,
}: {
  children: ReactNode
  baseUrl?: string
}) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const uid = user?.uid

  // Never show one user's cached data to the next: clear when the user changes or signs out.
  useEffect(() => () => queryClient.clear(), [queryClient, uid])

  // Remounting per user gives each session a fresh client and re-arms the 401 handler.
  return (
    <ApiClientProvider key={uid ?? 'anonymous'} baseUrl={baseUrl}>
      {children}
    </ApiClientProvider>
  )
}
