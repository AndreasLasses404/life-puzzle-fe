import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import type { GroceryItemResponse } from '@/shared/api/types'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { useDeleteGroceryItem, useUpdateGroceryItem } from '../api/useGroceryItemMutations'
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
  onClose: () => void
}

/** Edit an item's name and quantity, or delete it. Changes show at once (optimistic). */
export function GroceryItemSheet({ householdId, listId, item, onClose }: Props) {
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
  onDone,
}: {
  householdId: string
  listId: string
  item: GroceryItemResponse
  onDone: () => void
}) {
  const update = useUpdateGroceryItem(householdId, listId)
  const remove = useDeleteGroceryItem(householdId, listId)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<GroceryItemFormValues>({
    resolver: zodResolver(groceryItemSchema),
    defaultValues: { name: item.name, quantity: item.quantity ?? '' },
  })

  function onSubmit(values: GroceryItemFormValues) {
    update.mutate({ itemId: item.id, isChecked: item.isChecked, ...toItemBody(values) })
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
