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
    <li className="flex min-h-[50px] items-center gap-3">
      <Checkbox
        className="size-[22px] rounded-[7px] border-2 data-[state=checked]:border-primary data-[state=checked]:bg-primary"
        checked={item.isChecked}
        onCheckedChange={(checked) => onToggle(checked === true)}
        aria-label={item.name}
      />
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex flex-1 items-center gap-3 py-3 pr-1 text-left text-[15px] font-medium',
          item.isChecked && 'text-muted-foreground line-through',
        )}
      >
        <span className="flex-1">{item.name}</span>
        {item.quantity && <span className="text-xs text-muted-foreground">{item.quantity}</span>}
      </button>
    </li>
  )
}
