import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { ApiError } from '@/shared/api/apiError'
import type { PantryItemResponse } from '@/shared/api/types'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import {
  useCreatePantryItem,
  useDeletePantryItem,
  useUpdatePantryItem,
} from '../api/usePantryMutations'
import {
  emptyPantryItemValues,
  NO_STORAGE_PLACE,
  pantryItemSchema,
  toFormValues,
  toPantryBody,
  type PantryItemFormValues,
} from '../domain/pantryItemForm'
import { STORAGE_PLACES, storagePlaceLabels } from '../domain/storagePlace'

/** What the sheet shows: nothing, a new item, or an item as currently cached. */
export type PantrySheetTarget =
  null | { mode: 'create' } | { mode: 'edit'; item: PantryItemResponse }

interface Props {
  householdId: string
  target: PantrySheetTarget
  onClose: () => void
}

/** Add or edit a pantry item; deleting is offered when editing. Waits for the server's answer. */
export function PantryItemSheet({ householdId, target, onClose }: Props) {
  return (
    <ResponsiveSheet
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={target?.mode === 'edit' ? 'Ändra vara' : 'Ny vara'}
    >
      {target && (
        <PantryItemForm
          key={target.mode === 'edit' ? target.item.id : 'new'}
          householdId={householdId}
          item={target.mode === 'edit' ? target.item : null}
          onDone={onClose}
        />
      )}
    </ResponsiveSheet>
  )
}

const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

function PantryItemForm({
  householdId,
  item,
  onDone,
}: {
  householdId: string
  item: PantryItemResponse | null
  onDone: () => void
}) {
  const create = useCreatePantryItem(householdId)
  const update = useUpdatePantryItem(householdId)
  const remove = useDeletePantryItem(householdId)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PantryItemFormValues>({
    resolver: zodResolver(pantryItemSchema),
    defaultValues: item ? toFormValues(item) : emptyPantryItemValues,
  })
  const busy = create.isPending || update.isPending || remove.isPending

  // The error toast comes from the query client. A 409 keeps the sheet open (the item has been
  // refetched); a 404 means the item is gone, so there is nothing left to edit.
  const callbacks = {
    onSuccess: onDone,
    onError: (error: unknown) => {
      if (isNotFound(error)) onDone()
    },
  }

  function onSubmit(values: PantryItemFormValues) {
    const body = toPantryBody(values)
    if (item) update.mutate({ itemId: item.id, ...body }, callbacks)
    else create.mutate(body, callbacks)
  }

  const field = (id: keyof PantryItemFormValues) => `pantry-${id}`
  const error = (name: keyof PantryItemFormValues) =>
    errors[name] && <p className="text-destructive text-sm">{errors[name].message}</p>

  return (
    <>
      <form
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        noValidate
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor={field('name')}>Namn</Label>
          <Input
            id={field('name')}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            {...register('name')}
          />
          {error('name')}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor={field('quantity')}>Antal</Label>
            <Input
              id={field('quantity')}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={errors.quantity ? true : undefined}
              {...register('quantity')}
            />
            {error('quantity')}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={field('unit')}>Enhet</Label>
            <Input
              id={field('unit')}
              autoComplete="off"
              aria-invalid={errors.unit ? true : undefined}
              {...register('unit')}
            />
            {error('unit')}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={field('storagePlace')}>Förvaringsplats</Label>
          <Controller
            control={control}
            name="storagePlace"
            render={({ field: { value, onChange } }) => (
              <Select
                value={value === '' ? NO_STORAGE_PLACE : value}
                onValueChange={(next) => onChange(next === NO_STORAGE_PLACE ? '' : next)}
              >
                <SelectTrigger id={field('storagePlace')} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_STORAGE_PLACE}>Ingen</SelectItem>
                  {STORAGE_PLACES.map((place) => (
                    <SelectItem key={place} value={place}>
                      {storagePlaceLabels[place]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {error('storagePlace')}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor={field('frozenOn')}>Fryst den</Label>
            <Input
              id={field('frozenOn')}
              type="date"
              aria-invalid={errors.frozenOn ? true : undefined}
              {...register('frozenOn')}
            />
            {error('frozenOn')}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={field('bestBefore')}>Bäst före</Label>
            <Input
              id={field('bestBefore')}
              type="date"
              aria-invalid={errors.bestBefore ? true : undefined}
              {...register('bestBefore')}
            />
            {error('bestBefore')}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={field('lowStockThreshold')}>Lite kvar vid</Label>
          <Input
            id={field('lowStockThreshold')}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={errors.lowStockThreshold ? true : undefined}
            {...register('lowStockThreshold')}
          />
          {error('lowStockThreshold')}
        </div>
        <Button type="submit" disabled={busy}>
          Spara
        </Button>
        {item && (
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => setConfirmingDelete(true)}
          >
            Ta bort vara
          </Button>
        )}
      </form>
      {item && (
        <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Ta bort vara?</AlertDialogTitle>
              <AlertDialogDescription>{`${item.name} tas bort från skafferiet.`}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Avbryt</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => remove.mutate({ itemId: item.id }, callbacks)}
              >
                Ta bort
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  )
}
