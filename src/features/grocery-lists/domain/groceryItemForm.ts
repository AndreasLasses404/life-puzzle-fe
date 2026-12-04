import { z } from 'zod'

export const groceryItemSchema = z.object({
  name: z.string().trim().min(1, 'Ange en vara').max(200, 'Högst 200 tecken'),
  quantity: z.string().trim().max(50, 'Högst 50 tecken'),
})
export type GroceryItemFormValues = z.infer<typeof groceryItemSchema>

export function toItemBody({ name, quantity }: GroceryItemFormValues): {
  name: string
  quantity: string | null
} {
  return { name, quantity: quantity === '' ? null : quantity }
}
