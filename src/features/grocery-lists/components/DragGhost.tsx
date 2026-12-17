import type { CSSProperties } from 'react'
import { cn } from '@/shared/lib/cn'
import { ghostTransform } from '../dragSupport'

/** The most item rows the floating copy of a category shows. */
const MAX_GHOST_ITEMS = 5

/** Height of the header row, whose top-right corner sits at the pointer. */
const HEADER_HEIGHT_PX = 48
/** How far from the pointer corner the copy has faded out completely. */
const FADE_RADIUS_PX = 260

const FADE = `radial-gradient(circle at top right, black ${HEADER_HEIGHT_PX}px, transparent ${FADE_RADIUS_PX}px)`

/**
 * A static mask centred on the top-right corner (the pointer): opaque through the header row, fully
 * transparent 260px away, so the copy fades toward the bottom left (-webkit- for Safari/iOS).
 */
const GHOST_FADE_STYLE: CSSProperties = { maskImage: FADE, WebkitMaskImage: FADE }

interface Props {
  name: string
  /** The category the item would land in; null for a dragged category. */
  category: string | null
  /** Where the pointer went down; the drag hook moves the ghost from there. */
  origin: { x: number; y: number }
  /**
   * Set for a dragged category: the names of its unchecked items, shown (the first few) under the
   * header and fading out downward. Leave out for an item drag.
   */
  items?: string[]
}

/**
 * The floating copy of the item or category, hanging from the pointer: its top-right corner is at
 * the pointer and it extends left and down (see ghostTransform). The hook sets the transform of the
 * outer element straight in the DOM on every move (so it must not transition); the pick-up
 * animation (scale and fade in, off under prefers-reduced-motion) and the fade of a category's
 * copy are on the inner one.
 */
export function DragGhost({ name, category, origin, items }: Props) {
  const rows = items?.slice(0, MAX_GHOST_ITEMS)
  return (
    <div
      aria-hidden="true"
      data-drag-ghost=""
      style={{ transform: ghostTransform(origin.x, origin.y) }}
      className="pointer-events-none fixed top-0 left-0 z-50 max-w-[calc(100vw-2rem)]"
    >
      <div
        data-drag-ghost-inner=""
        style={rows ? GHOST_FADE_STYLE : undefined}
        className={cn(
          'origin-top-right -rotate-1 animate-in duration-[180ms] fade-in-0 zoom-in-90 motion-reduce:animate-none',
          rows && 'flex flex-col',
        )}
      >
        <div
          className={cn(
            'flex h-12 items-center gap-3 rounded-[14px] bg-card px-3.5 text-[15px] font-bold text-foreground shadow-xl ring-2 ring-primary',
          )}
        >
          <span className="text-primary">⠿</span>
          <span className="flex-1 truncate">{name}</span>
          {category !== null && (
            <span className="text-xs font-semibold text-muted-foreground">{`→ ${category}`}</span>
          )}
        </div>
        {rows && rows.length > 0 && (
          <ul
            data-drag-ghost-items=""
            className="mt-1 divide-y divide-secondary rounded-[14px] bg-card px-3.5 shadow-xl"
          >
            {rows.map((item, index) => (
              <li key={index} className="flex h-10 items-center text-[15px] text-foreground">
                <span className="truncate">{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
