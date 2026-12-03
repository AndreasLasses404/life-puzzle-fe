import { useMemo, type ReactNode } from 'react'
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
        onUnauthorized: createOnce(() => void signOut()),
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
  // Remounting per user gives each session a fresh client and re-arms the 401 handler.
  return (
    <ApiClientProvider key={user?.uid ?? 'anonymous'} baseUrl={baseUrl}>
      {children}
    </ApiClientProvider>
  )
}
