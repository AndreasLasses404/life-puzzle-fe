import { useState } from 'react'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import type { MonthDetailResponse } from '@/shared/api/types'
import { FormError } from '@/shared/ui/FormError'
import { useUpdateMonth } from '../api/useUpdateMonth'
import { InlineAmountField } from './InlineAmountField'

interface Props {
  householdId: string
  month: MonthDetailResponse
  editable: boolean
}

/** The shared food account: the month's food budget and what each participant puts in. */
export function FoodAccountCard({ householdId, month, editable }: Props) {
  const formatMoney = useFormatMoney()
  const [error, setError] = useState<unknown>(null)
  const update = useUpdateMonth(householdId, month.id)
  const count = month.participantIds.length

  async function save(foodBudget: number) {
    setError(null)
    try {
      await update.mutateAsync({ foodBudget, participantIds: month.participantIds })
      return true
    } catch (e) {
      setError(e)
      return false
    }
  }

  return (
    <section
      aria-label="Matkonto"
      className="flex flex-col gap-2.5 rounded-[20px] bg-card px-[18px] py-4"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">Matkonto</h2>
        <span className="text-xs text-muted-foreground">Gemensamt konto</span>
      </div>
      <InlineAmountField
        label="Matbudget per månad"
        value={month.foodBudget}
        editable={editable}
        onCommit={save}
      />
      <p className="text-[13px] text-muted-foreground">
        {`Delas lika: ${formatMoney(month.settlement.foodSharePerMember)} var, ${count} ${count === 1 ? 'person' : 'personer'}`}
      </p>
      <FormError error={error} />
    </section>
  )
}
