import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { useCreateEntry, useDeleteEntry } from '@/features/entries/api/useEntryMutations'
import { useSaveIncome } from '@/features/entries/api/useSaveIncome'
import { totalAmount } from '@/features/entries/domain/incomeSavePlan'
import { entryFormSchema } from '@/features/entries/entryForm'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import type { MonthDetailResponse, MonthEntryResponse } from '@/shared/api/types'
import { Button } from '@/shared/ui/button'
import { FormError } from '@/shared/ui/FormError'
import { Input } from '@/shared/ui/input'
import { InlineAmountField } from './InlineAmountField'

interface Props {
  householdId: string
  month: MonthDetailResponse
  member: { id: string; name: string }
  /** The card's heading: "Dina pengar" for the caller, the member's name otherwise. */
  title: string
  /** The heading above the expenses: "Dina utgifter" for the caller. */
  expensesTitle: string
  /** False on a settled month: the same figures as text, no controls. */
  editable: boolean
  onEditExpense: (entry: MonthEntryResponse) => void
}

interface AddErrors {
  description?: string
  amount?: string
}

const byCreatedAt = (a: MonthEntryResponse, b: MonthEntryResponse) =>
  a.createdAtUtc.localeCompare(b.createdAtUtc)

/** One member's money for the month: income, expenses with an inline add row. */
export function MemberMoneyCard({
  householdId,
  month,
  member,
  title,
  expensesTitle,
  editable,
  onEditExpense,
}: Props) {
  const formatMoney = useFormatMoney()
  const [error, setError] = useState<unknown>(null)
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [addErrors, setAddErrors] = useState<AddErrors>({})
  const income = useSaveIncome(householdId, month.id, member.id)
  const create = useCreateEntry(householdId, month.id)
  const remove = useDeleteEntry(householdId, month.id)
  const incomes = month.incomes.filter((e) => e.memberId === member.id)
  const expenses = month.expenses.filter((e) => e.memberId === member.id).sort(byCreatedAt)

  async function saveIncome(value: number) {
    setError(null)
    try {
      await income.save(incomes, value)
      return true
    } catch (e) {
      setError(e)
      return false
    }
  }

  async function removeExpense(entry: MonthEntryResponse) {
    setError(null)
    try {
      await remove.mutateAsync({ kind: 'expense', entryId: entry.id })
    } catch (e) {
      setError(e)
    }
  }

  async function addExpense(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const parsed = entryFormSchema.safeParse({
      kind: 'expense',
      memberId: member.id,
      description,
      amount,
    })
    if (!parsed.success) {
      const errors: AddErrors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if ((field === 'description' || field === 'amount') && !errors[field])
          errors[field] = issue.message
      }
      setAddErrors(errors)
      return
    }
    setAddErrors({})
    try {
      await create.mutateAsync(parsed.data)
      setDescription('')
      setAmount('')
    } catch (e) {
      setError(e)
    }
  }

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-[20px] bg-card px-[18px] py-4"
    >
      <h2 className="text-base font-bold">{title}</h2>
      <InlineAmountField
        label="Månadsinkomst efter skatt"
        value={totalAmount(incomes)}
        editable={editable}
        emptyMeansZero
        onCommit={saveIncome}
      />
      <div className="mt-1 flex items-baseline justify-between">
        <h3 className="text-sm font-bold">{expensesTitle}</h3>
        <span className="text-sm font-bold tabular-nums">{formatMoney(totalAmount(expenses))}</span>
      </div>
      {expenses.length > 0 && (
        <ul>
          {expenses.map((entry) => {
            const row = (
              <>
                <span className="flex-1 text-left">{entry.description}</span>
                <span className="font-semibold tabular-nums">{formatMoney(entry.amount)}</span>
              </>
            )
            return (
              <li key={entry.id} className="flex items-center border-b border-secondary">
                {editable ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onEditExpense(entry)}
                      className="flex min-h-[46px] flex-1 items-center gap-3 text-sm"
                    >
                      {row}
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Ta bort ${entry.description}`}
                      disabled={remove.isPending}
                      onClick={() => void removeExpense(entry)}
                    >
                      <X aria-hidden className="size-4" />
                    </Button>
                  </>
                ) : (
                  <div className="flex min-h-[46px] flex-1 items-center gap-3 text-sm">{row}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {editable && (
        <form onSubmit={(e) => void addExpense(e)} className="flex flex-col gap-1.5" noValidate>
          <div className="flex gap-2">
            <Input
              aria-label="Utgift"
              placeholder="Utgift, t.ex. Gym"
              autoComplete="off"
              value={description}
              aria-invalid={addErrors.description ? true : undefined}
              onChange={(e) => setDescription(e.target.value)}
              className="h-11 flex-1 rounded-xl text-sm"
            />
            <Input
              aria-label="Belopp"
              placeholder="kr"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              aria-invalid={addErrors.amount ? true : undefined}
              onChange={(e) => setAmount(e.target.value)}
              className="h-11 w-24 flex-none rounded-xl text-sm"
            />
            <Button
              type="submit"
              size="icon"
              aria-label="Lägg till utgift"
              disabled={create.isPending}
              className="size-11 flex-none rounded-xl"
            >
              <Plus aria-hidden className="size-5" />
            </Button>
          </div>
          {addErrors.description && (
            <p className="text-destructive text-sm">{addErrors.description}</p>
          )}
          {addErrors.amount && <p className="text-destructive text-sm">{addErrors.amount}</p>}
        </form>
      )}
      <FormError error={error} />
    </section>
  )
}
