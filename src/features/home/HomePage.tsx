import { Link } from 'react-router-dom'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap } from '@/features/members/memberNames'
import { useMonthByYearMonth } from '@/features/months/api/useMonthByYearMonth'
import { formatMonthStatus } from '@/features/months/domain/monthStatus'
import { SettlementSummaryCard } from '@/features/settlement/components/SettlementSummaryCard'
import { currentYearMonth, monthName } from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { FoodAccountCard } from './components/FoodAccountCard'
import { GroceryCard } from './components/GroceryCard'
import { HomeHeader } from './components/HomeHeader'
import { HouseholdIncomeCard } from './components/HouseholdIncomeCard'
import { IncomeSplitCard } from './components/IncomeSplitCard'
import { NeedsAttentionCard } from './components/NeedsAttentionCard'
import { PantryCard } from './components/PantryCard'
import { TodayScheduleCard } from './components/TodayScheduleCard'

/** The household's start screen: this month's money and the grocery list at a glance. */
export function HomePage() {
  const { id: householdId, name, memberId } = useCurrentHousehold()
  const ym = currentYearMonth()
  const lookup = useMonthByYearMonth(householdId, ym)
  const members = useMembers(householdId)
  const monthPath = paths.economyMonth(householdId, ym)
  const month = lookup.status === 'found' ? lookup.month : undefined
  const thisMonth = monthName(ym.month)
  const myRow = memberId
    ? month?.settlement.members.find((m) => m.memberId === memberId)
    : undefined
  const foodTodo =
    month?.status === 'Open' && myRow && myRow.foodAccountTransfer > 0
      ? { amount: myRow.foodAccountTransfer, to: monthPath }
      : undefined

  return (
    <div className="flex flex-col gap-3.5">
      <HomeHeader householdId={householdId} name={name} />
      {lookup.status === 'loading' && <Skeleton className="h-48 rounded-[20px]" />}
      {lookup.status === 'error' && <ErrorRetry error={lookup.error} onRetry={lookup.refetch} />}
      {lookup.status === 'missing' && (
        <Link to={monthPath} className="block rounded-[20px] bg-hero p-[18px] text-white">
          <span className="text-lg font-extrabold">
            {`${thisMonth.charAt(0).toUpperCase()}${thisMonth.slice(1)} är inte skapad än`}
          </span>
          <span className="mt-1 block text-sm text-hero-muted">Tryck för att skapa månaden</span>
        </Link>
      )}
      {month && (
        <SettlementSummaryCard
          settlement={month.settlement}
          memberNames={memberNameMap(members.data ?? [])}
          monthName={thisMonth}
          to={monthPath}
          myMemberId={memberId}
          statusLabel={formatMonthStatus(month.status, month.settledAtUtc, ym)}
        />
      )}
      {myRow && <IncomeSplitCard member={myRow} />}
      <TodayScheduleCard householdId={householdId} />
      <div className="grid grid-cols-2 gap-2.5">
        <GroceryCard householdId={householdId} />
        <PantryCard householdId={householdId} />
        {month && <FoodAccountCard month={month} to={monthPath} />}
        {month && <HouseholdIncomeCard month={month} to={monthPath} />}
      </div>
      <NeedsAttentionCard householdId={householdId} foodTodo={foodTodo} />
    </div>
  )
}
