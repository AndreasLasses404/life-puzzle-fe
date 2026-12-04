import { householdKeys } from '@/features/households/api/householdKeys'

export const groceryListKeys = {
  all: (householdId: string) => [...householdKeys.detail(householdId), 'grocery-lists'] as const,
  lists: (householdId: string) => [...groceryListKeys.all(householdId), 'list'] as const,
  detail: (householdId: string, listId: string) =>
    [...groceryListKeys.all(householdId), 'detail', listId] as const,
  /** Mutation key of every item change in a list; used to tell whether an item has one pending. */
  itemMutations: (householdId: string, listId: string) =>
    [...groceryListKeys.all(householdId), 'item-mutation', listId] as const,
}
