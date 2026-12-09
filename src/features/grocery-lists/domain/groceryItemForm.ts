import { z } from 'zod'
import { GROCERY_CATEGORY_VALUES, NO_CATEGORY } from './groceryCategory'

export const groceryItemSchema = z.object({
  name: z.string().trim().min(1, 'Ange en vara').max(200, 'Högst 200 tecken'),
  quantity: z.string().trim().max(50, 'Högst 50 tecken'),
  /** A known category, or empty / 'none' for no category. */
  category: z
    .union([z.enum(GROCERY_CATEGORY_VALUES), z.literal(NO_CATEGORY), z.literal('')])
    .optional(),
})
export type GroceryItemFormValues = z.infer<typeof groceryItemSchema>

export function toItemBody({ name, quantity, category }: GroceryItemFormValues): {
  name: string
  quantity: string | null
  category: string | null
} {
  return {
    name,
    quantity: quantity === '' ? null : quantity,
    category:
      category === undefined || category === '' || category === NO_CATEGORY ? null : category,
  }
}
