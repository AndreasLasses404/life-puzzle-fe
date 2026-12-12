import { useEffect, useRef, useState, type RefObject } from 'react'

/** Plumbing shared by the item drag (useItemDrag) and the category drag (useCategoryDrag). */

/** A click right after a drop is the tail of the gesture, not a tick or an open. */
export const CLICK_GUARD_MS = 300
/** The pointer this close to the top or bottom edge of the scroll container scrolls it. */
export const EDGE_PX = 40
export const SCROLL_STEP_PX = 10
/** How long the row or section that just landed shows its settle animation. */
export const LANDED_MS = 400

/** The floating copy rides next to the pointer. */
export const ghostTransform = (x: number, y: number) => `translate(${x + 14}px, ${y - 24}px)`

export interface Point {
  x: number
  y: number
}

export function scrollParent(element: Element): Element | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight)
      return node
  }
  return null
}

/** Moves the ghost with the pointer straight in the DOM, without a render. */
export function placeGhost(point: Point) {
  const element = document.querySelector<HTMLElement>('[data-drag-ghost]')
  if (element) element.style.transform = ghostTransform(point.x, point.y)
}

/** Only one drag (an item or a category) runs at a time; both hooks share one lock. */
export interface DragLock {
  readonly busy: boolean
  set(busy: boolean): void
}

export function useDragLock(): DragLock {
  const [lock] = useState<DragLock>(() => {
    let busy = false
    return {
      get busy() {
        return busy
      },
      set(value: boolean) {
        busy = value
      },
    }
  })
  return lock
}

/**
 * While a pointer drag runs: Escape cancels it (the handle has no focus then, so the window
 * listens), and a pointer resting near an edge of the scroll container scrolls it, after which
 * `onScrolled` re-aims the drop target, since the content moved under the pointer.
 */
export function usePointerDragEffects({
  active,
  pointer,
  scroller,
  onCancel,
  onScrolled,
}: {
  active: boolean
  pointer: RefObject<Point>
  scroller: RefObject<Element | null>
  onCancel: () => void
  onScrolled: () => void
}) {
  const callbacks = useRef({ onCancel, onScrolled })
  useEffect(() => {
    callbacks.current = { onCancel, onScrolled }
  })

  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') callbacks.current.onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  useEffect(() => {
    if (!active) return
    let frame = requestAnimationFrame(function tick() {
      const area = scroller.current
      const top = area ? area.getBoundingClientRect().top : 0
      const bottom = area ? area.getBoundingClientRect().bottom : window.innerHeight
      const y = pointer.current.y
      const by = y < top + EDGE_PX ? -SCROLL_STEP_PX : y > bottom - EDGE_PX ? SCROLL_STEP_PX : 0
      if (by !== 0) {
        if (area) area.scrollTop += by
        else window.scrollBy(0, by)
        callbacks.current.onScrolled()
      }
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [active, pointer, scroller])
}

/**
 * After a keyboard drop or cancel the handle may sit in a re-created or moved element: focus the
 * element with `attribute` = `id` until it has focus (at most a second).
 */
export function useFocusHandle(
  id: string | null,
  clear: () => void,
  attribute: 'data-handle' | 'data-cat-handle',
) {
  useEffect(() => {
    if (!id) return
    const handle = [...document.querySelectorAll<HTMLElement>(`[${attribute}]`)].find(
      (element) => element.getAttribute(attribute) === id,
    )
    if (handle && document.activeElement !== handle) handle.focus()
  })
  const latestClear = useRef(clear)
  useEffect(() => {
    latestClear.current = clear
  })
  useEffect(() => {
    if (!id) return
    const timer = setTimeout(() => latestClear.current(), 1000)
    return () => clearTimeout(timer)
  }, [id])
}

/** The id of the row or section that just landed, for its settle animation. */
export function useLanded() {
  const [landed, setLanded] = useState<string | null>(null)
  useEffect(() => {
    if (!landed) return
    const timer = setTimeout(() => setLanded(null), LANDED_MS)
    return () => clearTimeout(timer)
  }, [landed])
  return [landed, setLanded] as const
}
