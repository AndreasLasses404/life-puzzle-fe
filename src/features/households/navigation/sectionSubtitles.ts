import { isExpired, selectAttentionRows } from '@/features/pantry/domain/pantryCache'
import { occurrencesOnDay } from '@/features/schedule/domain/occurrences'
import type {
  PantryItemResponse,
  ScheduleOccurrenceResponse,
  TransferResponse,
} from '@/shared/api/types'
import { formatLocalTime, parseLocalDateTime, startOfDay } from '@/shared/domain/localDateTime'

/**
 * The live second line of each section in the features sheet. Pure: the caller resolves data,
 * names and formatting, so every wording is testable on its own.
 */

/** Ekonomi, month exists: the caller's transfer, or why there is none. */
export function economySubtitle(
  transfers: readonly TransferResponse[],
  memberId: string,
  nameOf: (memberId: string) => string,
  formatMoney: (amount: number) => string,
): string {
  if (transfers.length === 0) return 'Alla är jämnt'
  const incoming = transfers.find((t) => t.toMemberId === memberId)
  if (incoming)
    return `${nameOf(incoming.fromMemberId)} skickar dig ${formatMoney(incoming.amount)}`
  const outgoing = transfers.find((t) => t.fromMemberId === memberId)
  if (outgoing)
    return `Du skickar ${formatMoney(outgoing.amount)} till ${nameOf(outgoing.toMemberId)}`
  return 'Ingen överföring för dig'
}

/** Ekonomi, month not created. `monthName` is lower case ('december'). */
export function missingMonthSubtitle(monthName: string): string {
  return `${monthName.charAt(0).toLocaleUpperCase('sv-SE')}${monthName.slice(1)} är inte skapad än`
}

/** Schema: the first occurrence today that has not ended at `now`. */
export function scheduleSubtitle(
  occurrences: readonly ScheduleOccurrenceResponse[],
  now: Date,
): string {
  const next = occurrencesOnDay(occurrences, startOfDay(now)).find((o) => {
    const start = parseLocalDateTime(o.start)
    const end = parseLocalDateTime(o.end) ?? start
    return end !== null && end.getTime() > now.getTime()
  })
  if (!next) return 'Inget mer idag'
  const start = parseLocalDateTime(next.start)
  if (next.isAllDay || !start) return `${next.title} idag`
  return `${next.title} kl ${formatLocalTime(start)}`
}

/** Inköpslista, with an active list: items left, and who is shopping ('Du' for the caller). */
export function grocerySubtitle(toBuyCount: number, shopperName?: string): string {
  const left = `${toBuyCount} kvar`
  return shopperName ? `${left} · ${shopperName} handlar` : left
}

export const noGroceryListSubtitle = 'Ingen lista än'

/** Skafferi: the first row of the needs-attention list, or that nothing needs doing. */
export function pantrySubtitle(items: readonly PantryItemResponse[]): string {
  const [item] = selectAttentionRows(items, 1)
  if (!item) return 'Inget behöver åtgärdas'
  if (!item.isExpiringSoon) return `${item.name} håller på att ta slut`
  if (isExpired(item)) return `${item.name} har gått ut`
  const days = item.daysUntilExpiry
  if (days === 0) return `${item.name} går ut idag`
  if (days === 1) return `${item.name} går ut imorgon`
  if (days === null || days === undefined) return `${item.name} går ut snart`
  return `${item.name} går ut om ${days} dagar`
}

/** Accessible name of the Skafferi badge. */
export function alertCountLabel(count: number): string {
  return count === 1 ? '1 varning' : `${count} varningar`
}
