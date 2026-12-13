import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { createNameSchema, type NameFormValues } from '@/features/households/nameSchema'
import { useLowStockItems } from '@/features/pantry/api/usePantryItems'
import { paths } from '@/shared/routes/paths'
import { FormError } from '@/shared/ui/FormError'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useCreateGroceryList, useImportLowStockItems } from '../api/useGroceryListMutations'
import { useGroceryLists } from '../api/useGroceryLists'
import { lastDoneList } from '../domain/groceryOverview'

const MAX_NAME_LENGTH = 100
const DEFAULT_NAME = 'Veckohandling'
const SHOWN_PANTRY_NAMES = 3

type Start = 'empty' | 'pantry' | 'copy'

interface Props {
  householdId: string
  open: boolean
  onCancel: () => void
}

/** Creates a list (empty, from the pantry or a copy of the last one) and opens it. */
export function NewGroceryListSheet({ householdId, open, onCancel }: Props) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
      title="Ny lista"
    >
      <NewListForm householdId={householdId} open={open} onCancel={onCancel} />
    </ResponsiveSheet>
  )
}

function pantryHint(names: string[] | undefined): string | undefined {
  if (!names) return undefined
  if (names.length === 0) return 'Inget håller på att ta slut'
  const shown = names.slice(0, SHOWN_PANTRY_NAMES).join(', ')
  return names.length > SHOWN_PANTRY_NAMES
    ? `${shown} +${names.length - SHOWN_PANTRY_NAMES} till`
    : shown
}

function NewListForm({ householdId, open, onCancel }: Props) {
  const navigate = useNavigate()
  const create = useCreateGroceryList(householdId)
  const importLowStock = useImportLowStockItems(householdId)
  const { data: lists } = useGroceryLists(householdId)
  const { data: lowStock } = useLowStockItems(householdId, { enabled: open })
  const [start, setStart] = useState<Start>('empty')
  const [error, setError] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NameFormValues>({
    resolver: zodResolver(createNameSchema(MAX_NAME_LENGTH)),
    defaultValues: { name: DEFAULT_NAME },
  })

  const lastDone = lists ? lastDoneList(lists) : undefined
  const lowStockNames = lowStock?.items.map((i) => i.name)
  const pantryDisabled = lowStockNames?.length === 0
  // A list can lose its done list or pantry items while the sheet is open.
  const selected: Start =
    (start === 'pantry' && pantryDisabled) || (start === 'copy' && !lastDone) ? 'empty' : start

  const options: { value: Start; label: string; hint?: string; disabled?: boolean }[] = [
    { value: 'empty', label: 'Tom lista' },
    {
      value: 'pantry',
      label: 'Skafferiförslag',
      hint: pantryHint(lowStockNames),
      disabled: pantryDisabled,
    },
    {
      value: 'copy',
      label: 'Kopiera senaste listan',
      hint: lastDone ? lastDone.name : 'Inga klara listor än',
      disabled: !lastDone,
    },
  ]

  async function onSubmit({ name }: NameFormValues) {
    setError(null)
    try {
      const created = await create.mutateAsync(
        selected === 'copy' && lastDone ? { name, copyFromListId: lastDone.id } : { name },
      )
      if (selected === 'pantry') {
        try {
          await importLowStock.mutateAsync(created.id)
        } catch {
          toast.error('Kunde inte lägga till varor från skafferiet.')
        }
      }
      // Replace the `?ny=1` entry, so Back does not reopen the sheet. Leaving closes the sheet.
      await navigate(paths.groceryList(householdId, created.id), { replace: true })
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
        <Label htmlFor="new-list-name">Namn</Label>
        <Input
          id="new-list-name"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          {...register('name')}
        />
        {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Börja med</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex items-start gap-3 rounded-lg border p-3 has-[:disabled]:opacity-60"
          >
            <input
              type="radio"
              name="new-list-start"
              value={option.value}
              checked={selected === option.value}
              disabled={option.disabled}
              onChange={() => setStart(option.value)}
              className="mt-1"
            />
            <span className="flex flex-col">
              <span className="text-sm font-medium">{option.label}</span>
              {option.hint && <span className="text-sm text-muted-foreground">{option.hint}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <FormError error={error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Avbryt
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          Skapa lista
        </Button>
      </div>
    </form>
  )
}
