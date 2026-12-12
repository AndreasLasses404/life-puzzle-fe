import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Plus } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { FormError } from '@/shared/ui/FormError'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useAddGroceryItem } from '../api/useGroceryItemMutations'
import { CategorySelect } from './CategorySelect'
import {
  groceryItemSchema,
  toItemBody,
  type GroceryItemFormValues,
} from '../domain/groceryItemForm'

const field = 'h-12 rounded-[14px] bg-card text-[15px]'

/** Always-visible add row; stays focused on "Vara" so several items can be typed in a row. */
export function AddItemForm({
  householdId,
  listId,
  categories,
}: {
  householdId: string
  listId: string
  /** The list's category names in their order. */
  categories: readonly string[]
}) {
  const add = useAddGroceryItem(householdId, listId)
  const [error, setError] = useState<unknown>(null)
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GroceryItemFormValues>({
    resolver: zodResolver(groceryItemSchema),
    defaultValues: { name: '', quantity: '', category: '' },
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
      <div className="flex items-center gap-2">
        <div className="flex flex-1">
          <Label htmlFor="grocery-item-name" className="sr-only">
            Vara
          </Label>
          <Input
            id="grocery-item-name"
            className={field}
            placeholder="Lägg till vara, t.ex. havremjölk"
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            {...nameField}
            ref={(element) => {
              registerNameRef(element)
              nameInput.current = element
            }}
          />
        </div>
        <div className="flex w-20">
          <Label htmlFor="grocery-item-quantity" className="sr-only">
            Mängd
          </Label>
          <Input
            id="grocery-item-quantity"
            className={field}
            placeholder="Mängd"
            autoComplete="off"
            aria-invalid={errors.quantity ? true : undefined}
            {...register('quantity')}
          />
        </div>
        <Button
          type="submit"
          size="icon"
          aria-label="Lägg till"
          disabled={isSubmitting}
          className="size-12 shrink-0 rounded-[14px]"
        >
          <Plus aria-hidden className="size-[22px]" />
        </Button>
      </div>
      <div className="flex">
        <Label htmlFor="grocery-item-category" className="sr-only">
          Kategori
        </Label>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <CategorySelect
              id="grocery-item-category"
              categories={categories}
              size="sm"
              className="rounded-[10px] bg-card"
              placeholder="Kategori"
              value={field.value ?? ''}
              onValueChange={field.onChange}
            />
          )}
        />
      </div>
      {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
      {errors.quantity && <p className="text-destructive text-sm">{errors.quantity.message}</p>}
      <FormError error={error} />
    </form>
  )
}
