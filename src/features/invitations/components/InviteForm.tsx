import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { MemberResponse } from '@/shared/api/types'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useCreateInvitation } from '../api/useInvitationMutations'

const schema = z.object({
  email: z
    .string()
    .trim()
    .max(320, 'Högst 320 tecken')
    .pipe(z.email('Ange en giltig e-postadress')),
  memberId: z.string(),
})
type FormValues = z.infer<typeof schema>

interface Props {
  householdId: string
  unlinkedMembers: MemberResponse[]
  initialMemberId?: string
  onDone: () => void
}

export function InviteForm({ householdId, unlinkedMembers, initialMemberId = '', onDone }: Props) {
  const [error, setError] = useState<unknown>(null)
  const [sent, setSent] = useState(false)
  const create = useCreateInvitation(householdId)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', memberId: initialMemberId },
  })

  function onSubmit({ email, memberId }: FormValues) {
    setError(null)
    create.mutate(memberId ? { email, memberId } : { email }, {
      onSuccess: () => setSent(true),
      onError: setError,
    })
  }

  if (sent)
    return (
      <div className="flex flex-col gap-4">
        <p>Be personen logga in med det Google-kontot.</p>
        <Button type="button" onClick={onDone}>
          Klar
        </Button>
      </div>
    )

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="invite-email">E-postadress</Label>
        <Input
          id="invite-email"
          type="email"
          autoComplete="off"
          aria-invalid={errors.email ? true : undefined}
          {...register('email')}
        />
        {errors.email && <p className="text-destructive text-sm">{errors.email.message}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invite-member">Blir medlem</Label>
        <select
          id="invite-member"
          className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm"
          {...register('memberId')}
        >
          <option value="">Ny medlem</option>
          {unlinkedMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(error)}
        </p>
      )}
      <Button type="submit" disabled={create.isPending}>
        Skicka inbjudan
      </Button>
    </form>
  )
}
