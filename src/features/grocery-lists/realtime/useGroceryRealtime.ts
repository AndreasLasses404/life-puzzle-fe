import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { groceryListKeys } from '../api/groceryListKeys'
import { registerGroceryEventHandlers } from './groceryEventHandlers'
import { JoinRejectedError } from './groceryHub'
import { useGroceryHubFactory } from './groceryHubContext'

/** `unavailable`: the server refused to join (e.g. no longer a member); not shown to the user. */
export type GroceryRealtimeStatus =
  'connecting' | 'connected' | 'reconnecting' | 'offline' | 'unavailable'

/** Waits before restarting a closed connection: 2 s, 5 s, 10 s, then every 30 s. */
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 30_000]

/**
 * Keeps one hub connection joined to the household while mounted and applies its grocery events to
 * the query cache. After every (re)connect the grocery queries are refetched to catch up on missed
 * events. Remount (key) per household.
 */
export function useGroceryRealtime(householdId: string): GroceryRealtimeStatus {
  const createConnection = useGroceryHubFactory()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<GroceryRealtimeStatus>('connecting')

  useEffect(() => {
    const connection = createConnection()
    let disposed = false
    let rejected = false
    let connecting = false
    let attempt = 0
    let retryTimer: ReturnType<typeof setTimeout> | undefined

    registerGroceryEventHandlers(connection, queryClient, householdId)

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
