import { z } from 'zod'
import { optionCategory } from './groceryCategory'

export const groceryItemSchema = z.object({
  name: z.string().trim().min(1, 'Ange en vara').max(200, 'Högst 200 tecken'),
  quantity: z.string().trim().max(50, 'Högst 50 tecken'),
  /** A category select option value (see categoryOption), or '' for no choice. */
  category: z.string().optional(),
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
    category: optionCategory(category) ?? null,
  }
}
