import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/shared/api/apiError'
import { currentYearMonth, toRouteParam } from '@/shared/domain/yearMonth'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useCreateHousehold } from './api/useCreateHousehold'
import { setLastHouseholdId } from './lastHousehold'

const schema = z.object({
  name: z.string().trim().min(1, 'Ange ett namn').max(200, 'Högst 200 tecken'),
})
type FormValues = z.infer<typeof schema>

const NOT_INVITED = errorMessage(
  new ApiError({ status: 403, errorCode: 'Household.CreationNotAllowed' }),
)

export function CreateHouseholdPage() {
  const navigate = useNavigate()
  const create = useCreateHousehold()
  const [serverError, setServerError] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { name: '' } })

  const forbidden = serverError instanceof ApiError && serverError.status === 403

  function onSubmit({ name }: FormValues) {
    setServerError(null)
    create.mutate(name, {
      onSuccess: (created) => {
        setLastHouseholdId(created.id)
        void navigate(`/hushall/${created.id}/manad/${toRouteParam(currentYearMonth())}`)
      },
      onError: setServerError,
    })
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
          <Button type="submit" disabled={create.isPending}>
            Skapa hushåll
          </Button>
          {serverError !== null && (
            <p role="alert" className="text-destructive text-sm">
              {errorMessage(serverError)}
            </p>
          )}
        </form>
      )}
    </main>
  )
}
