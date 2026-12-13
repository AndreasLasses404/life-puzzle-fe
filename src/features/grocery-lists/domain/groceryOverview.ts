import type { GroceryListResponse } from '@/shared/api/types'

/** Pure view helpers for the lists overview and the list header. Dates are shown in local time. */
type ListLike = Pick<
  GroceryListResponse,
  'id' | 'status' | 'createdAtUtc' | 'completedAtUtc' | 'shopperMemberId'
>

const shortDate = new Intl.DateTimeFormat('sv-SE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})
const monthYear = new Intl.DateTimeFormat('sv-SE', { month: 'long', year: 'numeric' })

/** 'lör 5 dec' (the trailing period some runtimes add to the month is dropped). */
export function formatListDate(iso: string): string {
  return shortDate.format(new Date(iso)).replace(/\.$/, '')
}

/** 'December 2026' */
export function formatMonthHeading(iso: string): string {
  const text = monthYear.format(new Date(iso))
  return text.charAt(0).toLocaleUpperCase('sv-SE') + text.slice(1)
}

export const isDone = (list: Pick<GroceryListResponse, 'status'>) => list.status === 'Done'

const time = (iso: string) => Date.parse(iso)
const completedIso = (list: ListLike) => list.completedAtUtc ?? list.createdAtUtc

/** The date a list shows: completion for a done list, else creation. */
export const listDate = (list: ListLike) =>
  formatListDate(isDone(list) ? completedIso(list) : list.createdAtUtc)

/** Active lists, newest first (by creation). */
export function activeLists<T extends ListLike>(lists: readonly T[]): T[] {
  return lists.filter((l) => !isDone(l)).sort((a, b) => time(b.createdAtUtc) - time(a.createdAtUtc))
}

export interface MonthGroup<T> {
  key: string
  heading: string
  lists: T[]
}

/** Done lists grouped by the (local) month of completion; newest month and newest list first. */
export function doneListsByMonth<T extends ListLike>(lists: readonly T[]): MonthGroup<T>[] {
  const done = lists.filter(isDone).sort((a, b) => time(completedIso(b)) - time(completedIso(a)))
  const groups: MonthGroup<T>[] = []
  for (const list of done) {
    const at = new Date(completedIso(list))
    const key = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.lists.push(list)
    else groups.push({ key, heading: formatMonthHeading(completedIso(list)), lists: [list] })
  }
  return groups
}

/** The most recently completed list (as `doneListsByMonth` orders them), or undefined. */
export function lastDoneList<T extends ListLike>(lists: readonly T[]): T | undefined {
  return lists
    .filter(isDone)
    .reduce<T | undefined>(
      (best, list) => (!best || time(completedIso(list)) > time(completedIso(best)) ? list : best),
      undefined,
    )
}

/** 0 to 1; 0 for an empty list. */
export function progressFraction(checkedItemCount: number, itemCount: number): number {
  return itemCount <= 0 ? 0 : Math.min(1, checkedItemCount / itemCount)
}

type Named = readonly { id: string; name: string }[] | undefined

/** '<name> handlar' when the shopper is a known member, else 'Inte påbörjad'. */
export function shopperText(shopperMemberId: string | null | undefined, members: Named): string {
  const shopper = shopperMemberId ? members?.find((m) => m.id === shopperMemberId) : undefined
  return shopper ? `${shopper.name} handlar` : 'Inte påbörjad'
}

/** 'Klar av <name>', or just 'Klar' when the member is unknown. */
export function completedByText(
  completedByMemberId: string | null | undefined,
  members: Named,
): string {
  const member = completedByMemberId
    ? members?.find((m) => m.id === completedByMemberId)
    : undefined
  return member ? `Klar av ${member.name}` : 'Klar'
}
