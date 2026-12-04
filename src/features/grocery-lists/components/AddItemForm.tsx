import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/shared/ui/button'
import { FormError } from '@/shared/ui/FormError'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useAddGroceryItem } from '../api/useGroceryItemMutations'
import {
  groceryItemSchema,
  toItemBody,
  type GroceryItemFormValues,
} from '../domain/groceryItemForm'

/** Always-visible add row; stays focused on "Vara" so several items can be typed in a row. */
export function AddItemForm({ householdId, listId }: { householdId: string; listId: string }) {
  const add = useAddGroceryItem(householdId, listId)
  const [error, setError] = useState<unknown>(null)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GroceryItemFormValues>({
    resolver: zodResolver(groceryItemSchema),
    defaultValues: { name: '', quantity: '' },
  })
  // react-hook-form's setFocus does not refocus right after reset(); keep our own handle.
  const nameInput = useRef<HTMLInputElement | null>(null)
  const { ref: registerNameRef, ...nameField } = register('name')

  async function onSubmit(values: GroceryItemFormValues) {
    setError(null)
    try {
      await add.mutateAsync(toItemBody(values))
      reset()
      nameInput.current?.focus()
    } catch (e) {
      setError(e)
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      noValidate
      className="flex flex-col gap-2"
    >
      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <Label htmlFor="grocery-item-name">Vara</Label>
          <Input
            id="grocery-item-name"
            placeholder="Lägg till vara…"
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            {...nameField}
            ref={(element) => {
              registerNameRef(element)
              nameInput.current = element
            }}
          />
        </div>
        <div className="flex w-24 flex-col gap-1">
          <Label htmlFor="grocery-item-quantity">Mängd</Label>
          <Input
            id="grocery-item-quantity"
            autoComplete="off"
            aria-invalid={errors.quantity ? true : undefined}
            {...register('quantity')}
          />
        </div>
        <Button type="submit" disabled={isSubmitting}>
          Lägg till
        </Button>
      </div>
      {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
      {errors.quantity && <p className="text-destructive text-sm">{errors.quantity.message}</p>}
      <FormError error={error} />
    </form>
  )
}
