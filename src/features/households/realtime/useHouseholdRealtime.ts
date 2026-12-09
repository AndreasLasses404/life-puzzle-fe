import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { groceryListKeys } from '@/features/grocery-lists/api/groceryListKeys'
import { registerGroceryEventHandlers } from '@/features/grocery-lists/realtime/groceryEventHandlers'
import { pantryKeys } from '@/features/pantry/api/pantryKeys'
import { registerPantryEventHandlers } from '@/features/pantry/realtime/pantryEventHandlers'
import { JoinRejectedError } from '@/shared/realtime/householdHub'
import { useHouseholdHubFactory } from '@/shared/realtime/householdHubContext'

/** `unavailable`: the server refused to join (e.g. no longer a member); not shown to the user. */
export type HouseholdRealtimeStatus =
  'connecting' | 'connected' | 'reconnecting' | 'offline' | 'unavailable'

/** Waits before restarting a closed connection: 2 s, 5 s, 10 s, then every 30 s. */
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 30_000]

/**
 * Keeps the household's one hub connection joined while mounted and applies its events to the
 * query cache: each section registers its own handlers. After every (re)connect the sections'
 * queries are refetched to catch up on missed events. Remount (key) per household.
 */
export function useHouseholdRealtime(householdId: string): HouseholdRealtimeStatus {
  const createConnection = useHouseholdHubFactory()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<HouseholdRealtimeStatus>('connecting')

  useEffect(() => {
    const connection = createConnection()
    let disposed = false
    let rejected = false
    let connecting = false
    let attempt = 0
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    registerGroceryEventHandlers(connection, queryClient, householdId)
    registerPantryEventHandlers(connection, queryClient, householdId)

    function scheduleRetry() {
      clearTimeout(retryTimer)
      const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]
      attempt += 1
      retryTimer = setTimeout(() => void connect(), delay)
    }

    async function connect() {
      if (disposed || rejected || connecting) return
      connecting = true
      clearTimeout(retryTimer)
      try {
        if (connection.state === 'disconnected') await connection.start()
        await connection.join(householdId)
        if (disposed) return
        attempt = 0
        setStatus('connected')
        void queryClient.invalidateQueries({ queryKey: groceryListKeys.all(householdId) })
        void queryClient.invalidateQueries({ queryKey: pantryKeys.all(householdId) })
      } catch (error) {
        if (disposed) return
        if (error instanceof JoinRejectedError) {
          rejected = true
          setStatus('unavailable')
          void connection.stop()
        } else {
          setStatus('offline')
          scheduleRetry()
        }
      } finally {
        connecting = false
      }
    }

    connection.onReconnecting(() => {
      if (!disposed) setStatus('reconnecting')
    })
    connection.onReconnected(() => void connect())
    connection.onClose(() => {
      if (disposed || rejected) return
      setStatus('offline')
      scheduleRetry()
    })

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && connection.state === 'disconnected') {
        // A refusal may have been a passing server error: coming back to the app tries once more.
        rejected = false
        void connect()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    void connect()

    return () => {
      disposed = true
      clearTimeout(retryTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      const leave =
        connection.state === 'connected' ? connection.leave(householdId) : Promise.resolve()
      void leave.catch(() => undefined).finally(() => void connection.stop())
    }
  }, [createConnection, queryClient, householdId])

  return status
}
