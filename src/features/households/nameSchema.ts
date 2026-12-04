import { z } from 'zod'

/** A required, trimmed name of at most `maxLength` characters. */
export function createNameSchema(maxLength = 200) {
  return z.object({
    name: z.string().trim().min(1, 'Ange ett namn').max(maxLength, `Högst ${maxLength} tecken`),
  })
}

/** Name of a household or a member. */
export const nameSchema = createNameSchema()
export type NameFormValues = z.infer<typeof nameSchema>
