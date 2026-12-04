import { z } from 'zod'
import { amountSchema } from '@/shared/domain/money'

export const foodBudgetFormSchema = z.object({
  foodBudget: amountSchema,
  participantIds: z.array(z.string()).min(1, 'Minst en deltagare'),
})

export type FoodBudgetFormInput = z.input<typeof foodBudgetFormSchema>
export type FoodBudgetFormValues = z.output<typeof foodBudgetFormSchema>
