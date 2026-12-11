import { ghostTransform } from '../useItemDrag'

interface Props {
  name: string
  /** The category the item would land in; null in the flat list. */
  category: string | null
  /** Where the pointer went down; the drag hook moves the ghost from there. */
  origin: { x: number; y: number }
}

/** The floating copy of the item under the pointer. */
export function DragGhost({ name, category, origin }: Props) {
  return (
    <div
      aria-hidden="true"
      data-drag-ghost=""
      style={{ transform: ghostTransform(origin.x, origin.y) }}
      className="pointer-events-none fixed top-0 left-0 z-50 flex h-12 max-w-[calc(100vw-2rem)] -rotate-1 items-center gap-3 rounded-[14px] bg-card px-3.5 text-[15px] font-bold text-foreground shadow-xl ring-2 ring-primary"
    >
      <span className="text-primary">⠿</span>
      <span className="flex-1 truncate">{name}</span>
      {category !== null && (
        <span className="text-xs font-semibold text-muted-foreground">{`→ ${category}`}</span>
      )}
    </div>
  )
}
