import { Minus, Plus } from 'lucide-react'
import type { PantryItemResponse } from '@/shared/api/types'
import { Button } from '@/shared/ui/button'
import { formatQuantity } from '../domain/pantryCache'
import { PantryBadges } from './PantryBadges'

interface Props {
  item: PantryItemResponse
  onAdjust: (delta: number) => void
  onOpen: () => void
}

/** Name, quantity and badges (opens the item for editing) with − and + to adjust by one. */
export function PantryItemRow({ item, onAdjust, onOpen }: Props) {
  const quantity = item.unit
    ? `${formatQuantity(item.quantity)} ${item.unit}`
    : formatQuantity(item.quantity)
  return (
    <li className="flex min-h-[56px] items-center gap-2 py-1.5">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 flex-col items-start gap-1 py-1 text-left"
      >
        <span className="text-[15px] font-medium">{item.name}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>{quantity}</span>
          <PantryBadges item={item} />
        </span>
      </button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Minska ${item.name}`}
        disabled={item.quantity <= 0}
        onClick={() => onAdjust(-1)}
      >
        <Minus />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Öka ${item.name}`}
        onClick={() => onAdjust(1)}
      >
        <Plus />
      </Button>
    </li>
  )
}
