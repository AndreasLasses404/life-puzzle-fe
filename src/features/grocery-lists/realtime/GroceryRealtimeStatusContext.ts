import { createContext, useContext } from 'react'
import type { GroceryRealtimeStatus } from './useGroceryRealtime'

export const GroceryRealtimeStatusContext = createContext<GroceryRealtimeStatus>('connecting')

/** Live connection status of the Inköpslista section. */
export function useGroceryRealtimeStatus(): GroceryRealtimeStatus {
  return useContext(GroceryRealtimeStatusContext)
}
