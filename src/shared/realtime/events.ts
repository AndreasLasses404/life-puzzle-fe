import type {
  GroceryCategoryResponse,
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

export interface GroceryCategoryDeletedEvent {
  householdId: string
  groceryListId: string
  id: string
}

export interface GroceryCategoriesReorderedEvent {
  householdId: string
  groceryListId: string
  categories: GroceryCategoryResponse[]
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
  GroceryCategoryCreated: GroceryCategoryResponse
  GroceryCategoryUpdated: GroceryCategoryResponse
  GroceryCategoryDeleted: GroceryCategoryDeletedEvent
  GroceryCategoriesReordered: GroceryCategoriesReorderedEvent
  PantryItemCreated: PantryItemResponse
  PantryItemUpdated: PantryItemResponse
  PantryItemDeleted: PantryItemDeletedEvent
}
