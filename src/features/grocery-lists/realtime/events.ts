import type { GroceryItemResponse, GroceryListResponse } from '@/shared/api/types'

/** Hub event payloads that are not REST responses (not in the OpenAPI document). */
export interface GroceryListDeletedEvent {
  householdId: string
  groceryListId: string
}

export interface GroceryItemDeletedEvent {
  householdId: string
  groceryListId: string
  groceryItemId: string
}

/** Grocery events pushed by the household hub, by event name. */
export interface GroceryHubEvents {
  GroceryListCreated: GroceryListResponse
  GroceryListUpdated: GroceryListResponse
  GroceryListDeleted: GroceryListDeletedEvent
  GroceryItemCreated: GroceryItemResponse
  GroceryItemUpdated: GroceryItemResponse
  GroceryItemDeleted: GroceryItemDeletedEvent
}
