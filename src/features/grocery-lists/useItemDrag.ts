import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import type { GroceryItemResponse } from '@/shared/api/types'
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

/** A click right after a drop is the tail of the gesture, not a tick or an open. */
const CLICK_GUARD_MS = 300
/** The pointer this close to the top or bottom edge of the scroll container scrolls it. */
const EDGE_PX = 40
const SCROLL_STEP_PX = 10

export interface ItemDrag {
  itemId: string
  mode: 'pointer' | 'keyboard'
  target: DropTarget
  /** Pointer over a category but not over one of its rows: the drop goes last in it. */
  overZone: boolean
  /** Where the pointer went down, where the ghost starts. */
  origin: { x: number; y: number }
}

export interface RowDrag {
  dragged: boolean
  /** Where the landing line is drawn relative to this row. */
  line: 'before' | 'after' | null
}

interface Options {
  items: readonly GroceryItemResponse[]
  /** The shown (unticked) groups: the only drop targets. */
  groups: readonly ShownGroup[]
  /** False for the flat "Att köpa" list: no category in the ghost or the announcements. */
  grouped: boolean
  onMove: (move: MoveRequest) => void
}

/** The floating copy rides next to the pointer. */
export const ghostTransform = (x: number, y: number) => `translate(${x + 14}px, ${y - 24}px)`

function scrollParent(element: Element): Element | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight)
      return node
  }
  return null
}

/**
 * Drag and drop of unticked items by their handle: with a pointer (mouse or touch) or the keyboard
 * (Space/Enter picks up and drops, arrows move, Escape cancels). Hand-rolled; hit testing reads the
 * `data-row` (item id) and `data-catzone` (group key) attributes of the rendered rows and groups.
 */
export function useItemDrag({ items, groups, grouped, onMove }: Options) {
  const [drag, setDrag] = useState<ItemDrag | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [focusId, setFocusId] = useState<string | null>(null)
  const dragRef = useRef<ItemDrag | null>(null)
  const latest = useRef({ items, groups, grouped, onMove })
  const pointer = useRef({ x: 0, y: 0 })
  const scroller = useRef<Element | null>(null)
  const droppedAt = useRef(Number.NEGATIVE_INFINITY)

  useEffect(() => {
    latest.current = { items, groups, grouped, onMove }
  })

  const update = (next: ItemDrag | null) => {
    dragRef.current = next
    setDrag(next)
  }
  const describe = (itemId: string, target: DropTarget) =>
    describeTarget(latest.current.groups, itemId, target, { withCategory: latest.current.grouped })
  const nameOf = (itemId: string) => latest.current.items.find((i) => i.id === itemId)?.name ?? ''

  const placeGhost = () => {
    const element = document.querySelector<HTMLElement>('[data-drag-ghost]')
    if (element) element.style.transform = ghostTransform(pointer.current.x, pointer.current.y)
  }

  /** The drop target under the pointer; null when it is over no shown group. */
  const locate = (itemId: string): Pick<ItemDrag, 'target' | 'overZone'> | null => {
    if (typeof document.elementFromPoint !== 'function') return null
    const hit = document.elementFromPoint(pointer.current.x, pointer.current.y)
    const zone = hit?.closest('[data-catzone]')
    if (!hit || !zone) return null
    const group = latest.current.groups.find(
      (g) => groupKey(g) === zone.getAttribute('data-catzone'),
    )
    if (!group) return null
    const key = groupKey(group)
    const others = othersIn(group, itemId)
    const row = hit.closest('[data-row]')
    if (!row) return { target: { group: key, slot: others.length }, overZone: true }
    const rowId = row.getAttribute('data-row')
    if (rowId === itemId) {
      const own = group.items.findIndex((i) => i.id === itemId)
      return { target: { group: key, slot: own }, overZone: false }
    }
    const index = others.findIndex((i) => i.id === rowId)
    if (index === -1) return { target: { group: key, slot: others.length }, overZone: false }
    const box = row.getBoundingClientRect()
    const after = pointer.current.y > box.top + box.height / 2
    return { target: { group: key, slot: index + (after ? 1 : 0) }, overZone: false }
  }

  const follow = () => {
    const current = dragRef.current
    if (!current || current.mode !== 'pointer') return
    const found = locate(current.itemId)
    if (!found) return
    if (
      found.overZone === current.overZone &&
      found.target.group === current.target.group &&
      found.target.slot === current.target.slot
    )
      return
    update({ ...current, ...found })
  }

  const finish = (commit: boolean, { restoreFocus }: { restoreFocus: boolean }) => {
    const current = dragRef.current
    if (!current) return
    const { items: all, groups: shown, onMove: move } = latest.current
    update(null)
    droppedAt.current = Date.now()
    const plan = commit ? planDrop(all, shown, current.itemId, current.target) : null
    const name = nameOf(current.itemId)
    if (current.mode === 'keyboard') {
      if (commit) {
        const place = describe(current.itemId, current.target)
        setAnnouncement(plan ? `${name} flyttad, ${place}` : `${name} ligger kvar, ${place}`)
      } else {
        const home = originalTarget(shown, current.itemId)
        setAnnouncement(
          `Flytten avbröts, ${name} ligger kvar${home ? `, ${describe(current.itemId, home)}` : ''}`,
        )
      }
      if (restoreFocus) setFocusId(current.itemId)
    }
    if (plan) move(plan)
  }

  // Escape cancels a pointer drag; the handle has no focus then, so listen on the window.
  const pointerActive = drag?.mode === 'pointer'
  useEffect(() => {
    if (!pointerActive) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') finish(false, { restoreFocus: false })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // finish only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointerActive])

  // Scroll while the pointer rests near an edge; the content moves under it, so re-aim as well.
  useEffect(() => {
    if (!pointerActive) return
    let frame = requestAnimationFrame(function tick() {
      const area = scroller.current
      const top = area ? area.getBoundingClientRect().top : 0
      const bottom = area ? area.getBoundingClientRect().bottom : window.innerHeight
      const y = pointer.current.y
      const by = y < top + EDGE_PX ? -SCROLL_STEP_PX : y > bottom - EDGE_PX ? SCROLL_STEP_PX : 0
      if (by !== 0) {
        if (area) area.scrollTop += by
        else window.scrollBy(0, by)
        follow()
      }
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
    // follow only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointerActive])

  // After a keyboard drop the handle is where the item landed, possibly in a re-created row.
  useEffect(() => {
    if (!focusId) return
    const handle = [...document.querySelectorAll<HTMLElement>('[data-handle]')].find(
      (element) => element.dataset.handle === focusId,
    )
    if (handle && document.activeElement !== handle) handle.focus()
  })
  useEffect(() => {
    if (!focusId) return
    const timer = setTimeout(() => setFocusId(null), 1000)
    return () => clearTimeout(timer)
  }, [focusId])

  const pickUp = (itemId: string) => {
    const target = originalTarget(latest.current.groups, itemId)
    if (!target) return
    update({ itemId, mode: 'keyboard', target, overZone: false, origin: { x: 0, y: 0 } })
    setFocusId(null)
    setAnnouncement(
      `${nameOf(itemId)} vald, ${describe(itemId, target)}. Flytta med piltangenterna, släpp med mellanslag, avbryt med Escape.`,
    )
  }

  const handleProps = (item: GroceryItemResponse): ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (dragRef.current) return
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
      update({
        itemId: item.id,
        mode: 'pointer',
        target,
        overZone: false,
        origin: pointer.current,
      })
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      const current = dragRef.current
      if (current?.mode !== 'pointer' || current.itemId !== item.id) return
      pointer.current = { x: event.clientX, y: event.clientY }
      placeGhost()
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
          pickUp(item.id)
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
        setAnnouncement(`${item.name}, ${describe(item.id, next)}`)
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

  /** How a row shows the drag: dimmed while it is the dragged one, the landing line next to it. */
  const rowDrag = (item: GroceryItemResponse): RowDrag => {
    if (!drag) return { dragged: false, line: null }
    const dragged = drag.itemId === item.id
    const target = groups.find((g) => groupKey(g) === drag.target.group)
    if (!target) return { dragged, line: null }
    const others = othersIn(target, drag.itemId)
    const slot = Math.min(drag.target.slot, others.length)
    let line: RowDrag['line'] = null
    if (others.length === 0) line = dragged ? 'before' : null
    else if (others[slot]?.id === item.id) line = 'before'
    else if (slot === others.length && others[others.length - 1].id === item.id) line = 'after'
    return { dragged, line }
  }

  const dragged = drag ? items.find((i) => i.id === drag.itemId) : undefined
  const targetGroup = drag ? groups.find((g) => groupKey(g) === drag.target.group) : undefined
  const resolved = drag ? resolveTarget(groups, drag.itemId, drag.target) : null

  return {
    drag,
    /** True while an item is being dragged; the add form steps aside. */
    dragging: drag !== null,
    announcement,
    handleProps,
    rowDrag,
    /** The floating copy of the dragged item (pointer drags only). */
    ghost:
      drag?.mode === 'pointer' && dragged
        ? {
            name: dragged.name,
            label: grouped ? (targetGroup?.label ?? null) : null,
            origin: drag.origin,
          }
        : null,
    /** The group a "Släpp här" zone is shown in. */
    dropZoneGroup: drag?.mode === 'pointer' && drag.overZone && grouped ? resolved?.group : null,
    /** The group highlighted as the target. */
    targetGroup: drag && grouped ? (resolved?.group ?? null) : null,
    /** True within 300 ms after a drop or cancel. */
    justDropped: () => Date.now() - droppedAt.current < CLICK_GUARD_MS,
  }
}
