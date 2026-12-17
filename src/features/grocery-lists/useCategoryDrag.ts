import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import type { GroceryCategoryResponse } from '@/shared/api/types'
import { slotAt } from './domain/dragSlot'
import {
  clampCategorySlot,
  describeCategorySlot,
  originalCategorySlot,
  planCategoryDrop,
  stepCategorySlot,
} from './domain/groceryCategoryDrag'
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

type Category = Pick<GroceryCategoryResponse, 'id' | 'name'>

export interface CategoryDrag {
  categoryId: string
  mode: 'pointer' | 'keyboard'
  /** Where the category lands: the number of the other categories in front of it. */
  slot: number
  /** Where the pointer went down, where the ghost starts. */
  origin: Point
}

export interface CategoryDragState {
  /** A category drag is running: the section has a gap to open. */
  active: boolean
  /** This is the dragged category and the slot is elsewhere: its section collapses out of its place. */
  dragged: boolean
  /** This is the dragged category and the slot is still its own: it stays, dimmed. */
  lifted: boolean
  /** The landing place is right above this category: its gap is open. */
  gapBefore: boolean
  /** This category just landed: it shows its settle animation. */
  landed: boolean
}

interface Options {
  /** The list's real categories in their stored order ("Utan kategori" is none of them). */
  categories: readonly Category[]
  /** Called with all the category ids in their new order when a drop changes the order. */
  onReorder: (categoryIds: string[]) => void
  /** Shared with the item drag: one drag at a time. */
  lock: DragLock
  /** Writes to the page's aria-live region. */
  announce: (message: string) => void
}

const midpoint = (element: Element) => {
  const box = element.getBoundingClientRect()
  return box.top + box.height / 2
}

/**
 * Drag and drop of whole categories by the handle in their header, with a pointer (mouse or touch)
 * or the keyboard (Space/Enter picks up and drops, arrows move one place, Escape cancels, blur
 * cancels). The positions on offer are the slots between the real categories (see
 * groceryCategoryDrag.ts). Hit testing compares the pointer with the middle of each category's
 * `data-cat-section` element, so it never looks inside a category.
 */
export function useCategoryDrag({ categories, onReorder, lock, announce }: Options) {
  const [drag, setDrag] = useState<CategoryDrag | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [landed, setLanded] = useLanded()
  const dragRef = useRef<CategoryDrag | null>(null)
  const latest = useRef({ categories, onReorder, announce })
  const pointer = useRef<Point>({ x: 0, y: 0 })
  const scroller = useRef<Element | null>(null)
  const droppedAt = useRef(Number.NEGATIVE_INFINITY)

  useEffect(() => {
    latest.current = { categories, onReorder, announce }
  })

  const update = (next: CategoryDrag | null) => {
    dragRef.current = next
    lock.set(next !== null)
    setDrag(next)
  }
  const nameOf = (id: string) => latest.current.categories.find((c) => c.id === id)?.name ?? ''
  const describe = (id: string, slot: number) =>
    describeCategorySlot(latest.current.categories, id, slot)

  const follow = () => {
    const current = dragRef.current
    if (!current || current.mode !== 'pointer') return
    const sections = [...document.querySelectorAll('[data-cat-section]')].filter(
      (section) => section.getAttribute('data-cat-section') !== current.categoryId,
    )
    const slot = clampCategorySlot(
      latest.current.categories,
      current.categoryId,
      slotAt(sections.map(midpoint), pointer.current.y),
    )
    if (slot !== current.slot) update({ ...current, slot })
  }

  const finish = (commit: boolean, { restoreFocus }: { restoreFocus: boolean }) => {
    const current = dragRef.current
    if (!current) return
    const { categories: all, onReorder: reorder, announce: say } = latest.current
    update(null)
    droppedAt.current = Date.now()
    const order = commit ? planCategoryDrop(all, current.categoryId, current.slot) : null
    const name = nameOf(current.categoryId)
    if (current.mode === 'keyboard') {
      if (commit) {
        const place = describe(current.categoryId, current.slot)
        say(
          order ? `Kategorin ${name} flyttad, ${place}` : `Kategorin ${name} ligger kvar, ${place}`,
        )
      } else {
        const home = originalCategorySlot(all, current.categoryId)
        say(
          `Flytten avbröts, kategorin ${name} ligger kvar${
            home === null ? '' : `, ${describe(current.categoryId, home)}`
          }`,
        )
      }
      if (restoreFocus) setFocusId(current.categoryId)
    }
    if (order) {
      setLanded(current.categoryId)
      reorder(order)
    }
  }

  usePointerDragEffects({
    active: drag?.mode === 'pointer',
    pointer,
    scroller,
    onCancel: () => finish(false, { restoreFocus: false }),
    onScrolled: follow,
  })
  useFocusHandle(focusId, () => setFocusId(null), 'data-cat-handle')

  const pickUp = (id: string) => {
    const slot = originalCategorySlot(latest.current.categories, id)
    if (slot === null) return
    update({ categoryId: id, mode: 'keyboard', slot, origin: { x: 0, y: 0 } })
    setFocusId(null)
    latest.current.announce(
      `Kategorin ${nameOf(id)} vald, ${describe(id, slot)}. Flytta med piltangenterna, släpp med mellanslag, avbryt med Escape.`,
    )
  }

  const handleProps = (category: Category): ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (dragRef.current || lock.busy) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      const slot = originalCategorySlot(latest.current.categories, category.id)
      if (slot === null) return
      event.preventDefault()
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // No capture (synthetic events): the drag still follows the pointer events it gets.
      }
      scroller.current = scrollParent(event.currentTarget)
      pointer.current = { x: event.clientX, y: event.clientY }
      update({ categoryId: category.id, mode: 'pointer', slot, origin: pointer.current })
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      const current = dragRef.current
      if (current?.mode !== 'pointer' || current.categoryId !== category.id) return
      pointer.current = { x: event.clientX, y: event.clientY }
      placeGhost(pointer.current)
      follow()
    },
    onPointerUp() {
      if (dragRef.current?.categoryId === category.id && dragRef.current.mode === 'pointer')
        finish(true, { restoreFocus: false })
    },
    onPointerCancel() {
      if (dragRef.current?.categoryId === category.id && dragRef.current.mode === 'pointer')
        finish(false, { restoreFocus: false })
    },
    onLostPointerCapture() {
      if (dragRef.current?.categoryId === category.id && dragRef.current.mode === 'pointer')
        finish(false, { restoreFocus: false })
    },
    onContextMenu: (event) => event.preventDefault(),
    onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
      const current = dragRef.current
      const activate = event.key === 'Enter' || event.key === ' '
      if (!current) {
        if (activate) {
          event.preventDefault()
          if (!lock.busy) pickUp(category.id)
        }
        return
      }
      if (current.mode !== 'keyboard' || current.categoryId !== category.id) return
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const next = stepCategorySlot(
          latest.current.categories,
          category.id,
          current.slot,
          event.key === 'ArrowUp' ? -1 : 1,
        )
        if (next === null) return
        update({ ...current, slot: next })
        latest.current.announce(`${category.name}, ${describe(category.id, next)}`)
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
      if (dragRef.current?.categoryId === category.id && dragRef.current.mode === 'keyboard')
        finish(false, { restoreFocus: false })
    },
  })

  const dragged = drag ? categories.find((c) => c.id === drag.categoryId) : undefined
  const others = drag ? categories.filter((c) => c.id !== drag.categoryId) : []
  const slot = drag ? clampCategorySlot(categories, drag.categoryId, drag.slot) : 0
  /** The slot is still the dragged category's own: nothing moves until it changes. */
  const atHome = drag !== null && slot === originalCategorySlot(categories, drag.categoryId)

  /** How a category's section shows the drag: the dragged one collapses, the one the dragged lands before opens a gap. */
  const sectionDrag = (category: Category): CategoryDragState => ({
    active: drag !== null,
    dragged: drag?.categoryId === category.id && !atHome,
    lifted: drag?.categoryId === category.id && atHome,
    gapBefore: drag !== null && !atHome && others[slot]?.id === category.id,
    landed: landed === category.id,
  })

  return {
    drag,
    /** True while a category is being dragged. */
    dragging: drag !== null,
    handleProps,
    sectionDrag,
    /** The landing place is after the last real category (in front of "Utan kategori"). */
    endGap: drag !== null && !atHome && slot === others.length,
    /** The name of the dragged category, shown in the open gap. */
    placeholderName: dragged?.name ?? '',
    /** The floating copy of the dragged category (pointer drags only). */
    ghost: drag?.mode === 'pointer' && dragged ? { name: dragged.name, origin: drag.origin } : null,
    /** True within 300 ms after a drop or cancel. */
    justDropped: () => Date.now() - droppedAt.current < CLICK_GUARD_MS,
  }
}
