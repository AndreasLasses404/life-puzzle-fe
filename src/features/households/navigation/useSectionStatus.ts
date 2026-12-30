import { useGroceryList, useGroceryLists } from '@/features/grocery-lists/api/useGroceryLists'
import { partitionItems } from '@/features/grocery-lists/domain/groceryCache'
import { activeLists } from '@/features/grocery-lists/domain/groceryOverview'
import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap, nameOf } from '@/features/members/memberNames'
import { useMonthByYearMonth } from '@/features/months/api/useMonthByYearMonth'
import { useNeedsAttention } from '@/features/pantry/api/usePantryItems'
import { useWeekOccurrences } from '@/features/schedule/api/useScheduleOccurrences'
import { useNow } from '@/features/schedule/useNow'
import { startOfDay } from '@/shared/domain/localDateTime'
import { currentYearMonth, monthName } from '@/shared/domain/yearMonth'
import { useCurrentHousehold } from '../CurrentHouseholdContext'
import { useFormatMoney } from '../useFormatMoney'
import {
  economySubtitle,
  grocerySubtitle,
  missingMonthSubtitle,
  noGroceryListSubtitle,
  pantrySubtitle,
  scheduleSubtitle,
} from './sectionSubtitles'
import type { SectionKey } from './sections'

export interface SectionStatus {
  /** Live subtitle per section; a section is absent while its data loads or failed to load. */
  subtitles: Partial<Record<SectionKey, string>>
  /** Pantry items that need attention (the Skafferi badge); undefined until known. */
  pantryAlerts: number | undefined
}

/**
 * The household's current status for the features sheet, from the same queries Home uses (so the
 * cache is shared). Mount it only while the sheet is open: that is when the data is fetched.
 */
export function useSectionStatus(householdId: string): SectionStatus {
  const { memberId } = useCurrentHousehold()
  const formatMoney = useFormatMoney()
  const now = useNow()
  const members = useMembers(householdId)
  const ym = currentYearMonth(now)
  const month = useMonthByYearMonth(householdId, ym)
  const week = useWeekOccurrences(householdId, startOfDay(now))
  const lists = useGroceryLists(householdId)
  const picked = lists.data ? activeLists(lists.data)[0] : undefined
  const list = useGroceryList(householdId, picked?.id ?? '', { enabled: picked !== undefined })
  const pantry = useNeedsAttention(householdId)

  const subtitles: SectionStatus['subtitles'] = {}

  if (month.status === 'missing') subtitles.economy = missingMonthSubtitle(monthName(ym.month))
  if (month.status === 'found') {
    const names = memberNameMap(members.data ?? [])
    const { settlement } = month.month
    const name = (id: string) =>
      nameOf(names, id, settlement.members.find((m) => m.memberId === id)?.name)
    subtitles.economy = economySubtitle(settlement.transfers, memberId, name, formatMoney)
  }

  if (lists.data) {
    if (!picked) subtitles.groceries = noGroceryListSubtitle
    else if (list.data) {
      const shopperId = picked.shopperMemberId ?? null
      const shopperName =
        shopperId === null
          ? undefined
          : shopperId === memberId
            ? 'Du'
            : members.data?.find((m) => m.id === shopperId)?.name
      subtitles.groceries = grocerySubtitle(
        partitionItems(list.data.items).toBuy.length,
        shopperName,
      )
    }
  }

  if (week.data) subtitles.schedule = scheduleSubtitle(week.data, now)
  if (pantry.data) subtitles.pantry = pantrySubtitle(pantry.data.items)

  return { subtitles, pantryAlerts: pantry.data?.totalCount }
}
