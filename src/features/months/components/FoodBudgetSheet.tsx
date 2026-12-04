import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { ParticipantsFieldset } from '@/features/members/components/ParticipantsFieldset'
import { ApiError } from '@/shared/api/apiError'
import type { MemberResponse, MonthDetailResponse } from '@/shared/api/types'
import { formatAmountForInput } from '@/shared/domain/money'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { FormError } from '@/shared/ui/FormError'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { useUpdateMonth } from '../api/useUpdateMonth'
import {
  foodBudgetFormSchema,
  type FoodBudgetFormInput,
  type FoodBudgetFormValues,
} from '../foodBudgetForm'

interface Props {
  householdId: string
  month: MonthDetailResponse
  members: MemberResponse[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FoodBudgetSheet({ open, onOpenChange, ...rest }: Props) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Matbudget och deltagare">
      <FoodBudgetForm onClose={() => onOpenChange(false)} {...rest} />
    </ResponsiveSheet>
  )
}

function FoodBudgetForm({
  householdId,
  month,
  members,
  onClose,
}: Omit<Props, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const [error, setError] = useState<unknown>(null)
  const update = useUpdateMonth(householdId, month.id)
  const { register, handleSubmit, setValue, control, formState } = useForm<
    FoodBudgetFormInput,
    unknown,
    FoodBudgetFormValues
  >({
    resolver: zodResolver(foodBudgetFormSchema),
    defaultValues: {
      foodBudget: formatAmountForInput(month.foodBudget),
      participantIds: month.participantIds,
    },
  })
  const { errors } = formState
  const participantIds = useWatch({ control, name: 'participantIds' })

  function toggle(id: string, checked: boolean) {
    const next = checked ? [...participantIds, id] : participantIds.filter((p) => p !== id)
    setValue('participantIds', next, { shouldValidate: formState.isSubmitted })
  }

  function onSubmit(values: FoodBudgetFormValues) {
    setError(null)
    update.mutate(values, {
      onSuccess: onClose,
      onError: (e) => {
        if (e instanceof ApiError && e.status === 404) {
          onClose()
          toast.error(errorMessage(e))
          return
        }
        setError(e)
      },
    })
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="food-budget">Matbudget</Label>
        <Input
          id="food-budget"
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
        onToggle={toggle}
        error={errors.participantIds?.message}
        idPrefix="participant"
      />
      <FormError error={error} />
      <Button type="submit" disabled={update.isPending}>
        Spara
      </Button>
    </form>
  )
}
