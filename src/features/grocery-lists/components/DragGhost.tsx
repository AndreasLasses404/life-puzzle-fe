import { ghostTransform } from '../dragSupport'

interface Props {
  name: string
  /** The category the item would land in; null for a dragged category. */
  category: string | null
  /** Where the pointer went down; the drag hook moves the ghost from there. */
  origin: { x: number; y: number }
}

/**
 * The floating copy of the item or category under the pointer. The hook sets the transform of the
 * outer element straight in the DOM on every move (so it must not transition); the pick-up
 * animation (scale and fade in, off under prefers-reduced-motion) is on the inner one.
 */
export function DragGhost({ name, category, origin }: Props) {
  return (
    <div
      aria-hidden="true"
      data-drag-ghost=""
      style={{ transform: ghostTransform(origin.x, origin.y) }}
      className="pointer-events-none fixed top-0 left-0 z-50 max-w-[calc(100vw-2rem)]"
    >
      <div className="flex h-12 -rotate-1 animate-in items-center gap-3 rounded-[14px] bg-card px-3.5 text-[15px] font-bold text-foreground shadow-xl ring-2 ring-primary duration-[180ms] fade-in-0 zoom-in-90 motion-reduce:animate-none">
        <span className="text-primary">⠿</span>
        <span className="flex-1 truncate">{name}</span>
        {category !== null && (
          <span className="text-xs font-semibold text-muted-foreground">{`→ ${category}`}</span>
        )}
      </div>
    </div>
  )
}
