import type { HouseholdHubConnection, HouseholdHubState } from './householdHub'

/** A hub that connects and never pushes anything: the default in tests and the e2e build. */
export function createNoopHouseholdHub(): HouseholdHubConnection {
  let state: HouseholdHubState = 'disconnected'
  return {
    get state() {
      return state
    },
    start: () => {
      state = 'connected'
      return Promise.resolve()
    },
    stop: () => {
      state = 'disconnected'
      return Promise.resolve()
    },
    join: () => Promise.resolve(),
    leave: () => Promise.resolve(),
    on: () => {},
    onReconnecting: () => {},
    onReconnected: () => {},
    onClose: () => {},
  }
}
