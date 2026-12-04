import { useCallback, type ReactNode } from 'react'
import { useAuth } from '@/shared/auth/useAuth'
import { env } from '@/shared/config/env'
import { createGroceryHubConnection } from './groceryHub'
import { GroceryHubContext, type GroceryHubFactory } from './groceryHubContext'

/** Supplies how to open a hub connection: the real SignalR hub unless `createConnection` is given. */
export function GroceryHubProvider({
  createConnection,
  children,
}: {
  createConnection?: GroceryHubFactory
  children: ReactNode
}) {
  const { getIdToken } = useAuth()
  const createReal = useCallback(
    () => createGroceryHubConnection({ baseUrl: env.apiBaseUrl, getToken: getIdToken }),
    [getIdToken],
  )
  return (
    <GroceryHubContext.Provider value={createConnection ?? createReal}>
      {children}
    </GroceryHubContext.Provider>
  )
}
