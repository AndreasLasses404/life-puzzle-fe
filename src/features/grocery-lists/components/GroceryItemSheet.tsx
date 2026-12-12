import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import type { GroceryItemResponse } from '@/shared/api/types'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { useDeleteGroceryItem, useUpdateGroceryItem } from '../api/useGroceryItemMutations'
import { NO_CATEGORY_OPTION, categoryOption } from '../domain/groceryCategory'
import { CategorySelect } from './CategorySelect'
import {
  groceryItemSchema,
  toItemBody,
  type GroceryItemFormValues,
} from '../domain/groceryItemForm'

interface Props {
  householdId: string
  listId: string
  /** The item as currently cached; null closes the sheet (also when someone else deletes it). */
  item: GroceryItemResponse | null
  /** The list's category names in their order. */
  categories: readonly string[]
  onClose: () => void
}

/** Edit an item's name and quantity, or delete it. Changes show at once (optimistic). */
export function GroceryItemSheet({ householdId, listId, item, categories, onClose }: Props) {
  return (
    <ResponsiveSheet
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Ändra vara"
    >
      {item && (
        <ItemForm
          key={item.id}
          householdId={householdId}
          listId={listId}
          item={item}
          categories={categories}
          onDone={onClose}
        />
      )}
    </ResponsiveSheet>
  )
}

function ItemForm({
  householdId,
  listId,
  item,
  categories,
  onDone,
}: {
  householdId: string
  listId: string
  item: GroceryItemResponse
  categories: readonly string[]
  onDone: () => void
}) {
  const update = useUpdateGroceryItem(householdId, listId)
  const remove = useDeleteGroceryItem(householdId, listId)
  // A category the list does not have matches no option: the picker starts empty, and as long as
  // it is left alone the original value is sent back unchanged.
  const [initialCategory] = useState(() =>
    !item.category
      ? NO_CATEGORY_OPTION
      : categories.includes(item.category)
        ? categoryOption(item.category)
        : '',
  )
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<GroceryItemFormValues>({
    resolver: zodResolver(groceryItemSchema),
    defaultValues: { name: item.name, quantity: item.quantity ?? '', category: initialCategory },
  })

  function onSubmit(values: GroceryItemFormValues) {
    const body = toItemBody(values)
    const untouched = (values.category ?? '') === initialCategory
    update.mutate({
      itemId: item.id,
      isChecked: item.isChecked,
      ...body,
      category: untouched ? (item.category ?? null) : body.category,
      // PUT replaces the item, so the pantry link is passed on as it is.
      pantryItemId: item.pantryItemId ?? null,
      pantryQuantity: item.pantryQuantity ?? null,
    })
    onDone()
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      noValidate
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="grocery-edit-name">Vara</Label>
        <Input
          id="grocery-edit-name"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          {...register('name')}
        />
        {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="grocery-edit-quantity">Mängd</Label>
        <Input
          id="grocery-edit-quantity"
          autoComplete="off"
          aria-invalid={errors.quantity ? true : undefined}
          {...register('quantity')}
        />
        {errors.quantity && <p className="text-destructive text-sm">{errors.quantity.message}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="grocery-edit-category">Kategori</Label>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <CategorySelect
              id="grocery-edit-category"
              categories={categories}
              className="w-full"
              value={field.value ?? ''}
              onValueChange={field.onChange}
            />
          )}
        />
      </div>
      <Button type="submit">Spara</Button>
      <Button
        type="button"
        variant="destructive"
        onClick={() => {
          remove.mutate({ itemId: item.id })
          onDone()
        }}
      >
        Ta bort vara
      </Button>
    </form>
  )
}
