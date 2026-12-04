import { createContext, useContext } from 'react'
import type { GroceryHubConnection } from './groceryHub'

export type GroceryHubFactory = () => GroceryHubConnection

export const GroceryHubContext = createContext<GroceryHubFactory | null>(null)

export function useGroceryHubFactory(): GroceryHubFactory {
  const factory = useContext(GroceryHubContext)
  if (!factory) throw new Error('useGroceryHubFactory must be used within a GroceryHubProvider')
  return factory
}
