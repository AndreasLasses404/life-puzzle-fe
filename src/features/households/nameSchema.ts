import { z } from 'zod'

/** Name of a household or a member. */
export const nameSchema = z.object({
  name: z.string().trim().min(1, 'Ange ett namn').max(200, 'Högst 200 tecken'),
})
export type NameFormValues = z.infer<typeof nameSchema>
