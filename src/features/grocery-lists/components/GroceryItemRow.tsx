import type { GroceryItemResponse } from '@/shared/api/types'
import { cn } from '@/shared/lib/cn'
import { Checkbox } from '@/shared/ui/checkbox'

interface Props {
  item: Pick<GroceryItemResponse, 'name' | 'quantity' | 'isChecked'>
  onToggle: (checked: boolean) => void
  onOpen: () => void
}

/** A checkbox to tick the item off and its name/quantity, which opens the item for editing. */
export function GroceryItemRow({ item, onToggle, onOpen }: Props) {
  return (
    <li className="flex items-center gap-3">
      <Checkbox
        className="size-5"
        checked={item.isChecked}
        onCheckedChange={(checked) => onToggle(checked === true)}
        aria-label={item.name}
      />
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex flex-1 items-center gap-3 py-3 pr-2 text-left hover:bg-accent',
          item.isChecked && 'text-muted-foreground line-through',
        )}
      >
        <span className="flex-1">{item.name}</span>
        {item.quantity && <span className="text-sm text-muted-foreground">{item.quantity}</span>}
      </button>
    </li>
  )
}
