import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/shared/api/apiError'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { paths } from '@/shared/routes/paths'
import { FormError } from '@/shared/ui/FormError'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useCreateHousehold } from './api/useCreateHousehold'
import { CurrencySelect } from './components/CurrencySelect'
import { DEFAULT_CURRENCY } from './currencies'
import { setLastHouseholdId } from './lastHousehold'
import { nameSchema } from './nameSchema'

const createSchema = nameSchema.extend({ currency: z.string().min(1) })
type CreateFormValues = z.infer<typeof createSchema>

const NOT_INVITED = errorMessage(
  new ApiError({ status: 403, errorCode: 'Household.CreationNotAllowed' }),
)

export function CreateHouseholdPage() {
  const navigate = useNavigate()
  const create = useCreateHousehold()
  const [serverError, setServerError] = useState<unknown>(null)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateFormValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: '', currency: DEFAULT_CURRENCY },
  })

  const forbidden = serverError instanceof ApiError && serverError.status === 403

  function onSubmit({ name, currency }: CreateFormValues) {
    setServerError(null)
    create.mutate(
      { name, currency },
      {
        onSuccess: (created) => {
          setLastHouseholdId(created.id)
          void navigate(paths.household(created.id))
        },
        onError: setServerError,
      },
    )
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">Du är inte med i något hushåll än</h1>
      {forbidden ? (
        <p>{NOT_INVITED}</p>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          className="flex flex-col gap-4"
          noValidate
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="household-name">Namnge ditt hushåll</Label>
            <Input
              id="household-name"
              aria-invalid={errors.name ? true : undefined}
              {...register('name')}
            />
            {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
          </div>
          <Controller
            control={control}
            name="currency"
            render={({ field }) => (
              <CurrencySelect
                id="household-currency"
                className="flex flex-col gap-2"
                value={field.value}
                onValueChange={field.onChange}
              />
            )}
          />
          <Button type="submit" disabled={create.isPending}>
            Skapa hushåll
          </Button>
          <FormError error={serverError} />
        </form>
      )}
    </main>
  )
}
