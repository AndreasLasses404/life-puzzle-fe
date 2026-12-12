import type { GroceryItemResponse } from '@/shared/api/types'
import type { CategoryGroup } from './groceryCache'
import { dropIndex, rawCategory } from './groceryMove'

/** The shown (unticked) groups of a list, as the page renders them. */
export type ShownGroup = CategoryGroup<GroceryItemResponse>

/** Where a dragged item would land: a shown group and a slot among that group's other items. */
export interface DropTarget {
  /** {@link groupKey} of the shown group. */
  group: string
  /** 0..n: the number of the group's other items (the dragged one left out) in front of it. */
  slot: number
}

export interface MoveRequest {
  itemId: string
  category: string | null
  position: number
}

/** The key of the "Utan kategori" group. Category names are never blank, so no category has it. */
export const UNCATEGORIZED_KEY = ''

/** Identifies a shown group; also the value of its `data-catzone` attribute. */
export const groupKey = (group: Pick<ShownGroup, 'category'>): string =>
  group.category ?? UNCATEGORIZED_KEY

const findGroup = (groups: readonly ShownGroup[], key: string) =>
  groups.find((g) => groupKey(g) === key)

const groupOf = (groups: readonly ShownGroup[], itemId: string) =>
  groups.find((g) => g.items.some((i) => i.id === itemId))

/** The group's items without the dragged one. */
export const othersIn = (group: ShownGroup, movedId: string) =>
  group.items.filter((i) => i.id !== movedId)

/** Where the item sits now: the target of a drop that changes nothing. */
export function originalTarget(groups: readonly ShownGroup[], itemId: string): DropTarget | null {
  const group = groupOf(groups, itemId)
  if (!group) return null
  return { group: groupKey(group), slot: group.items.findIndex((i) => i.id === itemId) }
}

/** Clamps a target to a shown group and a valid slot; the item's own place when it names none. */
export function resolveTarget(
  groups: readonly ShownGroup[],
  itemId: string,
  target: DropTarget,
): DropTarget | null {
  const group = findGroup(groups, target.group)
  if (!group) return originalTarget(groups, itemId)
  const max = othersIn(group, itemId).length
  return { group: target.group, slot: Math.max(0, Math.min(target.slot, max)) }
}

/**
 * What to send for dropping `itemId` at `target`; null when the item stays in its slot. Dropping in
 * its own shown group keeps its raw category (an unknown one included); another group sends that
 * group's category, null for "Utan kategori". The index is counted in the server group (all items).
 */
export function planDrop(
  items: readonly GroceryItemResponse[],
  groups: readonly ShownGroup[],
  itemId: string,
  target: DropTarget,
): MoveRequest | null {
  const source = groupOf(groups, itemId)
  const to = findGroup(groups, target.group)
  const moved = source?.items.find((i) => i.id === itemId)
  if (!source || !to || !moved) return null
  const others = othersIn(to, itemId)
  const slot = Math.max(0, Math.min(target.slot, others.length))
  if (source === to && slot === source.items.indexOf(moved)) return null
  const category = source === to ? rawCategory(moved) : to.category
  return {
    itemId,
    category,
    position: dropIndex(items, itemId, category, others[slot]?.id ?? null),
  }
}

/**
 * One slot up (-1) or down (+1) among the shown items; at a group's edge into the neighbouring
 * shown group (its end going up, its start going down). Null at the top or bottom of the list.
 */
export function stepTarget(
  groups: readonly ShownGroup[],
  itemId: string,
  from: DropTarget,
  direction: -1 | 1,
): DropTarget | null {
  const index = groups.findIndex((g) => groupKey(g) === from.group)
  const group = groups[index]
  if (!group) return null
  const inGroup = othersIn(group, itemId).length
  if (direction === -1) {
    if (from.slot > 0) return { group: from.group, slot: from.slot - 1 }
    const previous = groups[index - 1]
    return previous ? { group: groupKey(previous), slot: othersIn(previous, itemId).length } : null
  }
  if (from.slot < inGroup) return { group: from.group, slot: from.slot + 1 }
  const next = groups[index + 1]
  return next ? { group: groupKey(next), slot: 0 } : null
}

/** "plats 2 av 4 i Mejeri": where the item lands in its target group, counted with the item itself. */
export function describeTarget(
  groups: readonly ShownGroup[],
  itemId: string,
  target: DropTarget,
): string {
  const group = findGroup(groups, target.group)
  if (!group) return ''
  const total = othersIn(group, itemId).length + 1
  return `plats ${Math.min(target.slot, total - 1) + 1} av ${total} i ${group.label}`
}
