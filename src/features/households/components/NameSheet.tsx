import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { FormError } from '@/shared/ui/FormError'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { createNameSchema, type NameFormValues } from '../nameSchema'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initialName?: string
  onSave: (name: string) => Promise<unknown>
  /** Defaults to 200. */
  maxLength?: number
  /** Set to false when `onSave` navigates away, which closes the sheet itself. */
  closeOnSave?: boolean
}

/** Sheet with a single name field: members, the household and grocery lists. */
export function NameSheet({
  open,
  onOpenChange,
  title,
  initialName = '',
  onSave,
  maxLength,
  closeOnSave = true,
}: Props) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={title}>
      <NameForm
        initialName={initialName}
        onSave={onSave}
        maxLength={maxLength}
        onSaved={() => {
          if (closeOnSave) onOpenChange(false)
        }}
      />
    </ResponsiveSheet>
  )
}

function NameForm({
  initialName,
  onSave,
  onSaved,
  maxLength,
}: Pick<Props, 'initialName' | 'onSave' | 'maxLength'> & { onSaved: () => void }) {
  const [error, setError] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NameFormValues>({
    resolver: zodResolver(createNameSchema(maxLength)),
    defaultValues: { name: initialName },
  })

  async function onSubmit({ name }: NameFormValues) {
    setError(null)
    try {
      await onSave(name)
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
        <Label htmlFor="name-sheet-name">Namn</Label>
        <Input
          id="name-sheet-name"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          {...register('name')}
        />
        {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
      </div>
      <FormError error={error} />
      <Button type="submit" disabled={isSubmitting}>
        Spara
      </Button>
    </form>
  )
}
