import { cn } from '@/shared/lib/cn'

interface Props {
  /** The dragged thing lands here: the gap is open and shows the placeholder. */
  open: boolean
  /** The name of the dragged item or category, shown faintly in the placeholder. */
  label: string
  /** An item gap is the height of a row, a category gap that of a category header. */
  kind: 'item' | 'category'
}

/**
 * The room a drag opens at its landing place. It is always mounted while a drag runs and only
 * changes height, so the rows around it slide apart and together with a CSS transition (off under
 * prefers-reduced-motion). The placeholder inside, marked `data-drop-placeholder`, exists only
 * while the gap is open.
 */
export function DropGap({ open, label, kind }: Props) {
  const item = kind === 'item'
  return (
    <div
      aria-hidden="true"
      className={cn(
        'overflow-hidden transition-[height,opacity] duration-[180ms] ease-out motion-reduce:transition-none',
        open ? (item ? 'h-[50px] opacity-100' : 'h-16 opacity-100') : 'h-0 opacity-0',
      )}
    >
      <div
        data-drop-placeholder={open ? kind : undefined}
        className={cn(
          'flex items-center rounded-[10px] border-2 border-dashed border-primary/60 bg-primary/10 px-3 text-sm font-medium text-primary/70',
          item ? 'my-0.5 h-[46px]' : 'mb-4 h-12 rounded-[20px]',
        )}
      >
        <span className="truncate">{label}</span>
      </div>
    </div>
  )
}
