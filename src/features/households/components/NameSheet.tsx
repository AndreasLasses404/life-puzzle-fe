import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { nameSchema, type NameFormValues } from '../nameSchema'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initialName?: string
  onSave: (name: string) => Promise<unknown>
}

/** Sheet with a single name field; used for adding/renaming members and renaming the household. */
export function NameSheet({ open, onOpenChange, title, initialName = '', onSave }: Props) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={title}>
      <NameForm initialName={initialName} onSave={onSave} onSaved={() => onOpenChange(false)} />
    </ResponsiveSheet>
  )
}

function NameForm({
  initialName,
  onSave,
  onSaved,
}: Pick<Props, 'initialName' | 'onSave'> & { onSaved: () => void }) {
  const [error, setError] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NameFormValues>({
    resolver: zodResolver(nameSchema),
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
      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(error)}
        </p>
      )}
      <Button type="submit">Spara</Button>
    </form>
  )
}
