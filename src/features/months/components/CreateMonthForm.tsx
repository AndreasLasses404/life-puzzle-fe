import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useMembers } from '@/features/members/api/useMembers'
import { isChild } from '@/features/members/memberKind'
import { ParticipantsFieldset } from '@/features/members/components/ParticipantsFieldset'
import type { MemberResponse, MonthResponse } from '@/shared/api/types'
import { formatAmountForInput } from '@/shared/domain/money'
import { formatYearMonth, type YearMonth } from '@/shared/domain/yearMonth'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { FormError } from '@/shared/ui/FormError'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Skeleton } from '@/shared/ui/skeleton'
import { useCreateMonth } from '../api/useCreateMonth'
import { useMonths } from '../api/useMonths'
import { findSourceMonth } from '../domain/monthSelection'
import {
  foodBudgetFormSchema,
  type FoodBudgetFormInput,
  type FoodBudgetFormValues,
} from '../foodBudgetForm'

interface Props {
  householdId: string
  ym: YearMonth
  onCancel: () => void
}

/** Plain create form: food budget and participants only, prefilled from the nearest earlier month. */
export function CreateMonthForm({ householdId, ym, onCancel }: Props) {
  const months = useMonths(householdId)
  const members = useMembers(householdId)

  // Only fail when needed data is missing: a failed background refetch must not unmount the form.
  if (!months.data || !members.data) {
    const failed = [months, members].filter((q) => q.error && !q.data)
    if (failed.length > 0)
      return (
        <ErrorRetry
          error={failed[0]?.error}
          onRetry={() => failed.forEach((q) => void q.refetch())}
        />
      )
    return <Skeleton className="h-40 w-full" aria-label="Laddar" />
  }
  return (
    <CreateMonthFormBody
      householdId={householdId}
      ym={ym}
      members={members.data}
      source={findSourceMonth(months.data, ym)}
      onCancel={onCancel}
    />
  )
}

interface BodyProps extends Props {
  members: MemberResponse[]
  source: MonthResponse | null
}

function CreateMonthFormBody({ householdId, ym, members, source, onCancel }: BodyProps) {
  const creator = useCreateMonth(householdId, ym)
  const { register, handleSubmit, setValue, control, formState } = useForm<
    FoodBudgetFormInput,
    unknown,
    FoodBudgetFormValues
  >({
    resolver: zodResolver(foodBudgetFormSchema),
    defaultValues: {
      foodBudget: source ? formatAmountForInput(source.foodBudget) : '',
      participantIds: source?.participantIds ?? members.filter((m) => !isChild(m)).map((m) => m.id),
    },
  })
  const { errors } = formState
  const participantIds = useWatch({ control, name: 'participantIds' })

  function toggleParticipant(id: string, checked: boolean) {
    const next = checked ? [...participantIds, id] : participantIds.filter((p) => p !== id)
    setValue('participantIds', next, { shouldValidate: formState.isSubmitted })
  }

  function submit(values: FoodBudgetFormValues) {
    creator.mutate(values)
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(submit)(e)}
      className="mx-auto flex w-full max-w-xl flex-col gap-4"
      noValidate
    >
      <h2 className="text-lg font-semibold">{`Skapa ${formatYearMonth(ym)}`}</h2>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-food-budget">Matbudget</Label>
        <Input
          id="new-food-budget"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={errors.foodBudget ? true : undefined}
          {...register('foodBudget')}
        />
        {errors.foodBudget && (
          <p className="text-destructive text-sm">{errors.foodBudget.message}</p>
        )}
      </div>
      <ParticipantsFieldset
        members={members}
        value={participantIds}
        onToggle={toggleParticipant}
        error={errors.participantIds?.message}
        idPrefix="new-participant"
      />
      <FormError error={creator.error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={creator.isPending}>
          Skapa månad
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Avbryt
        </Button>
      </div>
    </form>
  )
}
