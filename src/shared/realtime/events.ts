import type {
  GroceryItemResponse,
  GroceryItemsReorderedEvent,
  GroceryListResponse,
  PantryItemResponse,
} from '@/shared/api/types'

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

export interface PantryItemDeletedEvent {
  householdId: string
  pantryItemId: string
}

/** Events pushed by the household hub (grocery lists and pantry), by event name. */
export interface HouseholdHubEvents {
  GroceryListCreated: GroceryListResponse
  GroceryListUpdated: GroceryListResponse
  GroceryListDeleted: GroceryListDeletedEvent
  GroceryItemCreated: GroceryItemResponse
  GroceryItemUpdated: GroceryItemResponse
  GroceryItemDeleted: GroceryItemDeletedEvent
  GroceryItemsReordered: GroceryItemsReorderedEvent
  PantryItemCreated: PantryItemResponse
  PantryItemUpdated: PantryItemResponse
  PantryItemDeleted: PantryItemDeletedEvent
}
