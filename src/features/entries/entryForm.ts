import { z } from 'zod'
import { positiveAmountSchema } from '@/shared/domain/money'

export const entryFormSchema = z.object({
  kind: z.enum(['expense', 'income']),
  memberId: z.string().min(1, 'Välj vem'),
  description: z.string().trim().min(1, 'Ange en beskrivning').max(200, 'Högst 200 tecken'),
  amount: positiveAmountSchema,
})

export type EntryFormInput = z.input<typeof entryFormSchema>
export type EntryFormValues = z.output<typeof entryFormSchema>
