import { HubConnectionBuilder, HubConnectionState, type HubConnection } from '@microsoft/signalr'
import type { HouseholdHubEvents } from './events'

export type HouseholdHubState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

/** The household hub as the app uses it; the only seam to SignalR (tests and e2e use fakes). */
export interface HouseholdHubConnection {
  readonly state: HouseholdHubState
  start(): Promise<void>
  stop(): Promise<void>
  /** Rejects with {@link JoinRejectedError} when the server refuses (e.g. no longer a member). */
  join(householdId: string): Promise<void>
  leave(householdId: string): Promise<void>
  on<E extends keyof HouseholdHubEvents>(
    event: E,
    handler: (payload: HouseholdHubEvents[E]) => void,
  ): void
  onReconnecting(callback: () => void): void
  onReconnected(callback: () => void): void
  onClose(callback: (error?: Error) => void): void
}

/** The server refused to add this connection to the household (not retried). */
export class JoinRejectedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'JoinRejectedError'
  }
}

const HUB_PATH = '/hubs/households'

const states: Record<HubConnectionState, HouseholdHubState> = {
  [HubConnectionState.Disconnected]: 'disconnected',
  [HubConnectionState.Disconnecting]: 'disconnected',
  [HubConnectionState.Connecting]: 'connecting',
  [HubConnectionState.Connected]: 'connected',
  [HubConnectionState.Reconnecting]: 'reconnecting',
}

export function createHouseholdHubConnection({
  baseUrl,
  getToken,
}: {
  baseUrl: string
  getToken: () => Promise<string | null>
}): HouseholdHubConnection {
  // Browsers cannot send headers on a WebSocket: the token goes in the access_token query parameter.
  const connection: HubConnection = new HubConnectionBuilder()
    .withUrl(`${baseUrl}${HUB_PATH}`, { accessTokenFactory: async () => (await getToken()) ?? '' })
    .withAutomaticReconnect()
    .build()

  async function invoke(method: 'JoinHousehold' | 'LeaveHousehold', householdId: string) {
    try {
      await connection.invoke(method, householdId)
    } catch (error) {
      // Still connected: the server itself threw (HubException), so retrying won't help.
      if (connection.state === HubConnectionState.Connected) {
        throw new JoinRejectedError(error instanceof Error ? error.message : String(error))
      }
      throw error
    }
  }

  return {
    get state() {
      return states[connection.state]
    },
    start: () => connection.start(),
    stop: () => connection.stop(),
    join: (householdId) => invoke('JoinHousehold', householdId),
    leave: (householdId) => invoke('LeaveHousehold', householdId),
    on: (event, handler) => connection.on(event, handler),
    onReconnecting: (callback) => connection.onreconnecting(() => callback()),
    onReconnected: (callback) => connection.onreconnected(() => callback()),
    onClose: (callback) => connection.onclose(callback),
  }
}
