import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import type { GroceryItemResponse } from '@/shared/api/types'
import { slotAt } from './domain/dragSlot'
import {
  describeTarget,
  groupKey,
  originalTarget,
  othersIn,
  planDrop,
  resolveTarget,
  stepTarget,
  type DropTarget,
  type MoveRequest,
  type ShownGroup,
} from './domain/groceryDrag'
import {
  CLICK_GUARD_MS,
  placeGhost,
  scrollParent,
  useFocusHandle,
  useLanded,
  usePointerDragEffects,
  type DragLock,
  type Point,
} from './dragSupport'

export { ghostTransform } from './dragSupport'

export interface ItemDrag {
  itemId: string
  mode: 'pointer' | 'keyboard'
  target: DropTarget
  /** Where the pointer went down, where the ghost starts. */
  origin: Point
}

export interface RowDrag {
  /** An item drag is running: the row has a gap to open. */
  active: boolean
  /** This row is the dragged one and the target is elsewhere: it collapses out of its place. */
  dragged: boolean
  /** This row is the dragged one and the target is still its own place: it stays, dimmed. */
  lifted: boolean
  /** The landing place is right above this row: its gap is open. */
  gapBefore: boolean
  /** This row just landed: it shows its settle animation. */
  landed: boolean
  /** The name of the dragged item, shown in the open gap. */
  placeholderName: string
}

interface Options {
  items: readonly GroceryItemResponse[]
  /** The shown (unticked) groups: the only drop targets. */
  groups: readonly ShownGroup[]
  onMove: (move: MoveRequest) => void
  /** Shared with the category drag: one drag at a time. */
  lock: DragLock
  /** Writes to the page's aria-live region. */
  announce: (message: string) => void
}

/** The hit box of a row without its gap: what the pointer is compared with. */
const midpoint = (element: Element) => {
  const box = element.getBoundingClientRect()
  return box.top + box.height / 2
}

/**
 * Drag and drop of unticked items by their handle: with a pointer (mouse or touch) or the keyboard
 * (Space/Enter picks up and drops, arrows move, Escape cancels). Hand-rolled; hit testing reads the
 * `data-catzone` (group key) attribute of the rendered groups and the `data-row-body` (item id)
 * attribute of their rows.
 */
export function useItemDrag({ items, groups, onMove, lock, announce }: Options) {
  const [drag, setDrag] = useState<ItemDrag | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [landed, setLanded] = useLanded()
  const dragRef = useRef<ItemDrag | null>(null)
  const latest = useRef({ items, groups, onMove, announce })
  const pointer = useRef<Point>({ x: 0, y: 0 })
  const scroller = useRef<Element | null>(null)
  const droppedAt = useRef(Number.NEGATIVE_INFINITY)

  useEffect(() => {
    latest.current = { items, groups, onMove, announce }
  })

  const update = (next: ItemDrag | null) => {
    dragRef.current = next
    lock.set(next !== null)
    setDrag(next)
  }
  const describe = (itemId: string, target: DropTarget) =>
    describeTarget(latest.current.groups, itemId, target)
  const nameOf = (itemId: string) => latest.current.items.find((i) => i.id === itemId)?.name ?? ''

  /**
   * The drop target under the pointer; null when it is over no shown group. The slot is the number
   * of the group's other rows that lie above the pointer, so over a heading it is the first slot
   * and below the last row (the add form, say) the last.
   */
  const locate = (itemId: string): DropTarget | null => {
    if (typeof document.elementFromPoint !== 'function') return null
    const hit = document.elementFromPoint(pointer.current.x, pointer.current.y)
    const zone = hit?.closest('[data-catzone]')
    if (!zone) return null
    const group = latest.current.groups.find(
      (g) => groupKey(g) === zone.getAttribute('data-catzone'),
    )
    if (!group) return null
    const rows = [...zone.querySelectorAll('[data-row-body]')].filter(
      (row) => row.getAttribute('data-row-body') !== itemId,
    )
    const slot = Math.min(slotAt(rows.map(midpoint), pointer.current.y), rows.length)
    return { group: groupKey(group), slot }
  }

  const follow = () => {
    const current = dragRef.current
    if (!current || current.mode !== 'pointer') return
    const found = locate(current.itemId)
    if (!found) return
    if (found.group === current.target.group && found.slot === current.target.slot) return
    update({ ...current, target: found })
  }

  const finish = (commit: boolean, { restoreFocus }: { restoreFocus: boolean }) => {
    const current = dragRef.current
    if (!current) return
    const { items: all, groups: shown, onMove: move, announce: say } = latest.current
    update(null)
    droppedAt.current = Date.now()
    const plan = commit ? planDrop(all, shown, current.itemId, current.target) : null
    const name = nameOf(current.itemId)
    if (current.mode === 'keyboard') {
      if (commit) {
        const place = describe(current.itemId, current.target)
        say(plan ? `${name} flyttad, ${place}` : `${name} ligger kvar, ${place}`)
      } else {
        const home = originalTarget(shown, current.itemId)
        say(
          `Flytten avbröts, ${name} ligger kvar${home ? `, ${describe(current.itemId, home)}` : ''}`,
        )
      }
      if (restoreFocus) setFocusId(current.itemId)
    }
    if (plan) {
      setLanded(current.itemId)
      move(plan)
    }
  }

  const pointerActive = drag?.mode === 'pointer'
  usePointerDragEffects({
    active: pointerActive,
    pointer,
    scroller,
    onCancel: () => finish(false, { restoreFocus: false }),
    onScrolled: follow,
  })
  useFocusHandle(focusId, () => setFocusId(null), 'data-handle')

  const pickUp = (itemId: string) => {
    const target = originalTarget(latest.current.groups, itemId)
    if (!target) return
    update({ itemId, mode: 'keyboard', target, origin: { x: 0, y: 0 } })
    setFocusId(null)
    latest.current.announce(
      `${nameOf(itemId)} vald, ${describe(itemId, target)}. Flytta med piltangenterna, släpp med mellanslag, avbryt med Escape.`,
    )
  }

  const handleProps = (item: GroceryItemResponse): ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (dragRef.current || lock.busy) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      const target = originalTarget(latest.current.groups, item.id)
      if (!target) return
      event.preventDefault()
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // No capture (synthetic events): the drag still follows the pointer events it gets.
      }
      scroller.current = scrollParent(event.currentTarget)
      pointer.current = { x: event.clientX, y: event.clientY }
      update({ itemId: item.id, mode: 'pointer', target, origin: pointer.current })
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      const current = dragRef.current
      if (current?.mode !== 'pointer' || current.itemId !== item.id) return
      pointer.current = { x: event.clientX, y: event.clientY }
      placeGhost(pointer.current)
      follow()
    },
    onPointerUp() {
      if (dragRef.current?.itemId === item.id && dragRef.current.mode === 'pointer')
        finish(true, { restoreFocus: false })
    },
    onPointerCancel() {
      if (dragRef.current?.itemId === item.id && dragRef.current.mode === 'pointer')
        finish(false, { restoreFocus: false })
    },
    onLostPointerCapture() {
      if (dragRef.current?.itemId === item.id && dragRef.current.mode === 'pointer')
        finish(false, { restoreFocus: false })
    },
    onContextMenu: (event) => event.preventDefault(),
    onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
      const current = dragRef.current
      const activate = event.key === 'Enter' || event.key === ' '
      if (!current) {
        if (activate) {
          event.preventDefault()
          if (!lock.busy) pickUp(item.id)
        }
        return
      }
      if (current.mode !== 'keyboard' || current.itemId !== item.id) return
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const next = stepTarget(
          latest.current.groups,
          item.id,
          current.target,
          event.key === 'ArrowUp' ? -1 : 1,
        )
        if (!next) return
        update({ ...current, target: next })
        latest.current.announce(`${item.name}, ${describe(item.id, next)}`)
      } else if (activate) {
        event.preventDefault()
        finish(true, { restoreFocus: true })
      } else if (event.key === 'Escape') {
        event.preventDefault()
        finish(false, { restoreFocus: true })
      }
    },
    // A button acts on Space when the key is released: the keydown above already handled it.
    onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
      if (event.key === ' ') event.preventDefault()
    },
    onBlur() {
      if (dragRef.current?.itemId === item.id && dragRef.current.mode === 'keyboard')
        finish(false, { restoreFocus: false })
    },
  })

  const dragged = drag ? items.find((i) => i.id === drag.itemId) : undefined
  const targetGroup = drag ? groups.find((g) => groupKey(g) === drag.target.group) : undefined
  const resolved = drag ? resolveTarget(groups, drag.itemId, drag.target) : null
  /**
   * The target is still the dragged item's own place: nothing moves, so the layout stays as it was
   * (the row keeps its room, dimmed, and no gap opens) until the target changes.
   */
  const home = drag ? originalTarget(groups, drag.itemId) : null
  const atHome =
    !!resolved && !!home && resolved.group === home.group && resolved.slot === home.slot

  /**
   * How a row shows the drag: the dragged one collapses once the target leaves its place, and the row the item will land in front of
   * opens a gap above itself (the placeholder). A landing at the end of a group is {@link endGap}.
   */
  const rowDrag = (item: GroceryItemResponse): RowDrag => {
    const isLanded = landed === item.id
    if (!drag) {
      return {
        active: false,
        dragged: false,
        lifted: false,
        gapBefore: false,
        landed: isLanded,
        placeholderName: '',
      }
    }
    let gapBefore = false
    if (!atHome && resolved && item.id !== drag.itemId && targetGroup) {
      gapBefore = othersIn(targetGroup, drag.itemId)[resolved.slot]?.id === item.id
    }
    return {
      active: true,
      dragged: drag.itemId === item.id && !atHome,
      lifted: drag.itemId === item.id && atHome,
      gapBefore,
      landed: isLanded,
      placeholderName: dragged?.name ?? '',
    }
  }

  /** The landing place is at the end of this group (or the group has no other item). */
  const endGap = (key: string): boolean =>
    !!drag &&
    !atHome &&
    !!resolved &&
    resolved.group === key &&
    !!targetGroup &&
    resolved.slot === othersIn(targetGroup, drag.itemId).length

  return {
    drag,
    /** True while an item is being dragged. */
    dragging: drag !== null,
    handleProps,
    rowDrag,
    endGap,
    /** The name of the dragged item, shown in the open gap. */
    placeholderName: dragged?.name ?? '',
    /** The floating copy of the dragged item (pointer drags only). */
    ghost:
      drag?.mode === 'pointer' && dragged
        ? {
            name: dragged.name,
            label: targetGroup?.label ?? null,
            origin: drag.origin,
          }
        : null,
    /** The group highlighted as the target. */
    targetGroup: drag ? (resolved?.group ?? null) : null,
    /** True within 300 ms after a drop or cancel. */
    justDropped: () => Date.now() - droppedAt.current < CLICK_GUARD_MS,
  }
}
