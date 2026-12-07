import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { createNameSchema } from '@/features/households/nameSchema'
import { FormError } from '@/shared/ui/FormError'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { memberKindLabels, memberKinds, type MemberKind } from '../memberKind'

export interface MemberFormValues {
  name: string
  kind: MemberKind
}

const memberFormSchema = createNameSchema().extend({ kind: z.enum(['Adult', 'Child']) })

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initialName?: string
  initialKind?: MemberKind
  /** The owner must be an adult: the Barn option is disabled. */
  isOwner?: boolean
  onSave: (values: MemberFormValues) => Promise<unknown>
}

/** Sheet for adding or editing a member: name and Vuxen/Barn. */
export function MemberSheet({
  open,
  onOpenChange,
  title,
  initialName = '',
  initialKind = 'Adult',
  isOwner = false,
  onSave,
}: Props) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={title}>
      <MemberForm
        initialName={initialName}
        initialKind={initialKind}
        isOwner={isOwner}
        onSave={onSave}
        onSaved={() => onOpenChange(false)}
      />
    </ResponsiveSheet>
  )
}

function MemberForm({
  initialName,
  initialKind,
  isOwner,
  onSave,
  onSaved,
}: Required<Pick<Props, 'initialName' | 'initialKind' | 'isOwner' | 'onSave'>> & {
  onSaved: () => void
}) {
  const [error, setError] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: { name: initialName, kind: initialKind },
  })

  async function onSubmit(values: MemberFormValues) {
    setError(null)
    try {
      await onSave(values)
      onSaved()
    } catch (e) {
      setError(e)
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="member-sheet-name">Namn</Label>
        <Input
          id="member-sheet-name"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          {...register('name')}
        />
        {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
      </div>
      <Controller
        control={control}
        name="kind"
        render={({ field }) => (
          <div className="flex flex-col gap-2">
            <span id="member-sheet-kind" className="text-sm font-medium">
              Typ
            </span>
            <div role="radiogroup" aria-labelledby="member-sheet-kind" className="flex gap-2">
              {memberKinds.map((kind) => {
                const disabled = isOwner && kind === 'Child'
                const checked = field.value === kind
                return (
                  <Button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-describedby={disabled ? 'member-sheet-kind-hint' : undefined}
                    variant={checked ? 'default' : 'outline'}
                    size="sm"
                    disabled={disabled}
                    onClick={() => field.onChange(kind)}
                  >
                    {memberKindLabels[kind]}
                  </Button>
                )
              })}
            </div>
            {isOwner && (
              <p id="member-sheet-kind-hint" className="text-muted-foreground text-sm">
                Ägaren måste vara vuxen
              </p>
            )}
          </div>
        )}
      />
      <FormError error={error} />
      <Button type="submit" disabled={isSubmitting}>
        Spara
      </Button>
    </form>
  )
}
