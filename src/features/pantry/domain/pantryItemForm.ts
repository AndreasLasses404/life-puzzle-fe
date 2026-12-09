import { z } from 'zod'
import type { CreatePantryItemRequest, PantryItemResponse } from '@/shared/api/types'
import { isStoragePlace, type StoragePlace } from './storagePlace'

/** The select's value for "no storage place" (an empty string is not a valid Radix item value). */
export const NO_STORAGE_PLACE = 'none'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Parses a decimal typed by a person ("2", "1,5", "0.25"); NaN for anything else. */
export function parseDecimal(text: string): number {
  const normalized = text.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN
}

function isRealDate(value: string): boolean {
  if (!DATE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

const optionalDate = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || isRealDate(v), message)

export const pantryItemSchema = z.object({
  name: z.string().trim().min(1, 'Ange ett namn').max(200, 'Högst 200 tecken'),
  quantity: z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      if (value === '') ctx.addIssue({ code: 'custom', message: 'Ange antal' })
      else if (Number.isNaN(parseDecimal(value)))
        ctx.addIssue({ code: 'custom', message: 'Ange ett tal som är 0 eller mer' })
    }),
  unit: z.string().trim().max(20, 'Högst 20 tecken'),
  /** A storage place, or '' for none. */
  storagePlace: z
    .string()
    .refine((v): boolean => v === '' || isStoragePlace(v), 'Välj kyl, frys eller skåp'),
  frozenOn: optionalDate('Ange ett giltigt datum'),
  bestBefore: optionalDate('Ange ett giltigt datum'),
  lowStockThreshold: z
    .string()
    .trim()
    .refine((v) => v === '' || !Number.isNaN(parseDecimal(v)), 'Ange ett tal som är 0 eller mer'),
})
export type PantryItemFormValues = z.infer<typeof pantryItemSchema>

export const emptyPantryItemValues: PantryItemFormValues = {
  name: '',
  quantity: '',
  unit: '',
  storagePlace: '',
  frozenOn: '',
  bestBefore: '',
  lowStockThreshold: '',
}

const toText = (value: number | null | undefined) =>
  value === null || value === undefined ? '' : String(value).replace('.', ',')

/** Form values of an existing item. */
export function toFormValues(item: PantryItemResponse): PantryItemFormValues {
  return {
    name: item.name,
    quantity: toText(item.quantity),
    unit: item.unit ?? '',
    storagePlace: isStoragePlace(item.storagePlace) ? item.storagePlace : '',
    frozenOn: item.frozenOn ?? '',
    bestBefore: item.bestBefore ?? '',
    lowStockThreshold: toText(item.lowStockThreshold),
  }
}

/** Request body of validated values: empty optional fields become null. */
export function toPantryBody(values: PantryItemFormValues): CreatePantryItemRequest {
  return {
    name: values.name.trim(),
    quantity: parseDecimal(values.quantity),
    unit: values.unit.trim() === '' ? null : values.unit.trim(),
    storagePlace: values.storagePlace === '' ? null : (values.storagePlace as StoragePlace),
    frozenOn: values.frozenOn.trim() === '' ? null : values.frozenOn.trim(),
    bestBefore: values.bestBefore.trim() === '' ? null : values.bestBefore.trim(),
    lowStockThreshold:
      values.lowStockThreshold.trim() === '' ? null : parseDecimal(values.lowStockThreshold),
  }
}
