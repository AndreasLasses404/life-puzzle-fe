import type { GroceryHubEvents } from '@/features/grocery-lists/realtime/events'
import {
  JoinRejectedError,
  type GroceryHubConnection,
  type GroceryHubState,
} from '@/features/grocery-lists/realtime/groceryHub'

type Handler = (payload: never) => void

/** In-memory hub for tests: records calls and lets the test push events and connection changes. */
export function createFakeGroceryHub() {
  const handlers = new Map<string, Handler[]>()
  const reconnecting: (() => void)[] = []
  const reconnected: (() => void)[] = []
  const closed: ((error?: Error) => void)[] = []
  let state: GroceryHubState = 'disconnected'
  let failingStarts = 0
  let joinRejected = false

  const hub = {
    starts: 0,
    stops: 0,
    joined: [] as string[],
    left: [] as string[],
    get state() {
      return state
    },
    start() {
      hub.starts += 1
      if (failingStarts > 0) {
        failingStarts -= 1
        return Promise.reject(new Error('start failed'))
      }
      state = 'connected'
      return Promise.resolve()
    },
    stop() {
      hub.stops += 1
      state = 'disconnected'
      return Promise.resolve()
    },
    join(householdId: string) {
      if (joinRejected) return Promise.reject(new JoinRejectedError('Not a member'))
      hub.joined.push(householdId)
      return Promise.resolve()
    },
    leave(householdId: string) {
      hub.left.push(householdId)
      return Promise.resolve()
    },
    on<E extends keyof GroceryHubEvents>(
      event: E,
      handler: (payload: GroceryHubEvents[E]) => void,
    ) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler as Handler])
    },
    onReconnecting: (cb: () => void) => void reconnecting.push(cb),
    onReconnected: (cb: () => void) => void reconnected.push(cb),
    onClose: (cb: (error?: Error) => void) => void closed.push(cb),

    emit<E extends keyof GroceryHubEvents>(event: E, payload: GroceryHubEvents[E]) {
      for (const handler of handlers.get(event) ?? [])
        (handler as (p: GroceryHubEvents[E]) => void)(payload)
    },
    simulateReconnecting() {
      state = 'reconnecting'
      reconnecting.forEach((cb) => cb())
    },
    simulateReconnected() {
      state = 'connected'
      reconnected.forEach((cb) => cb())
    },
    simulateClose() {
      state = 'disconnected'
      closed.forEach((cb) => cb(new Error('closed')))
    },
    failNextStarts(count = 1) {
      failingStarts = count
    },
    rejectJoin() {
      joinRejected = true
    },
  } satisfies GroceryHubConnection & Record<string, unknown>

  return hub
}

export type FakeGroceryHub = ReturnType<typeof createFakeGroceryHub>
