import type { ButtonHTMLAttributes } from 'react'
import type { GroceryItemResponse } from '@/shared/api/types'
import { cn } from '@/shared/lib/cn'
import { Checkbox } from '@/shared/ui/checkbox'
import type { RowDrag } from '../useItemDrag'
import { DropGap } from './DropGap'

interface Props {
  item: Pick<GroceryItemResponse, 'id' | 'name' | 'quantity' | 'isChecked'>
  onToggle: (checked: boolean) => void
  onOpen: () => void
  /** Done list: the checkbox is disabled and the row does not open the item. */
  readOnly?: boolean
  /** Present on unticked rows of an open list: the drag handle's props and how the row shows a running drag. */
  drag?: { handleProps: ButtonHTMLAttributes<HTMLButtonElement>; state: RowDrag }
}

/** A checkbox to tick the item off and its name/quantity, which opens the item for editing. */
export function GroceryItemRow({ item, onToggle, onOpen, readOnly = false, drag }: Props) {
  const state = drag?.state
  const rowClass = cn(
    'flex flex-1 items-center gap-3 py-3 pr-1 text-left text-[15px] font-medium',
    item.isChecked && 'text-muted-foreground line-through',
  )
  const content = (
    <>
      <span className="flex-1">{item.name}</span>
      {item.quantity && <span className="text-xs text-muted-foreground">{item.quantity}</span>}
    </>
  )
  return (
    // While the target is its own place the dragged row stays as it is, dimmed. Once the target
    // moves away it collapses (its height animates to 0 through the grid track) and the gap at the
    // landing place takes its room. It stays mounted, for the handle holds the pointer.
    <li
      data-row={drag ? item.id : undefined}
      className={cn(
        'grid grid-rows-[1fr] transition-[grid-template-rows] duration-[180ms] ease-out motion-reduce:transition-none',
        state?.dragged && 'grid-rows-[0fr] border-b-0',
        state?.lifted && 'opacity-40',
        state?.landed && 'animate-in fade-in-60 zoom-in-95 motion-reduce:animate-none',
      )}
    >
      <div className={cn('min-h-0', state?.dragged && 'overflow-hidden')}>
        {state?.active && (
          <DropGap kind="item" open={state.gapBefore} label={state.placeholderName} />
        )}
        <div
          data-row-body={drag ? item.id : undefined}
          className="relative flex min-h-[50px] items-center gap-3"
        >
          <Checkbox
            className="size-[22px] rounded-[7px] border-2 data-[state=checked]:border-primary data-[state=checked]:bg-primary"
            checked={item.isChecked}
            disabled={readOnly}
            onCheckedChange={(checked) => onToggle(checked === true)}
            aria-label={item.name}
          />
          {readOnly ? (
            <div className={rowClass}>{content}</div>
          ) : (
            <button type="button" onClick={onOpen} className={rowClass}>
              {content}
            </button>
          )}
          {drag && (
            <button
              type="button"
              aria-label={`Flytta ${item.name}`}
              data-handle={item.id}
              {...drag.handleProps}
              className="flex h-[46px] w-11 flex-none cursor-grab touch-none select-none items-center justify-center rounded-lg text-xl leading-none text-muted-foreground [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-ring"
              style={{ touchAction: 'none' }}
            >
              <span aria-hidden="true">⠿</span>
            </button>
          )}
        </div>
      </div>
    </li>
  )
}
