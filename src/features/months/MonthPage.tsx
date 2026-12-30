import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { canWriteEntry } from '@/features/entries/domain/entryWriteAccess'
import { totalAmount } from '@/features/entries/domain/incomeSavePlan'
import { EntrySheet } from '@/features/entries/components/EntrySheet'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap, nameOf } from '@/features/members/memberNames'
import { SettlementSummaryCard } from '@/features/settlement/components/SettlementSummaryCard'
import type { MemberResponse, MonthDetailResponse, MonthEntryResponse } from '@/shared/api/types'
import {
  currentYearMonth,
  fromRouteParam,
  monthName,
  toRouteParam,
  type YearMonth,
} from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { FormError } from '@/shared/ui/FormError'
import { Skeleton } from '@/shared/ui/skeleton'
import { useCreateLatestNextMonth } from './api/useCreateNextMonth'
import { useMonthByYearMonth } from './api/useMonthByYearMonth'
import { CopiedFromNote } from './components/CopiedFromNote'
import { NewMonthButton } from './components/NewMonthButton'
import { useAllMonthsView } from './allMonthsView'
import { AllMonthsToggle } from './components/AllMonthsToggle'
import { FoodAccountCard } from './components/FoodAccountCard'
import { FoodBudgetSheet } from './components/FoodBudgetSheet'
import { MemberMoneyCard } from './components/MemberMoneyCard'
import { MissingMonth } from './components/MissingMonth'
import { MonthHeader } from './components/MonthHeader'
import { MonthHistoryList } from './components/MonthHistoryList'
import { MonthMenu } from './components/MonthMenu'
import { RestOfHouseholdCard } from './components/RestOfHouseholdCard'
import { formatMonthStatus, isSettled } from './domain/monthStatus'

export function MonthPage() {
  const { yearMonth = '' } = useParams()
  const { id: householdId, memberId } = useCurrentHousehold()
  const ym = fromRouteParam(yearMonth)
  const allMonths = useAllMonthsView()
  if (!ym) return <Navigate to={`../${toRouteParam(currentYearMonth())}`} relative="path" replace />
  if (allMonths) {
    return (
      <div key={yearMonth} className="flex flex-col gap-4">
        <div className="flex justify-end">
          <AllMonthsToggle />
        </div>
        <MonthHistoryList householdId={householdId} current={ym} />
      </div>
    )
  }
  return <MonthView key={yearMonth} householdId={householdId} myMemberId={memberId} ym={ym} />
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-2 py-2" aria-busy="true" aria-label="Laddar">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  )
}

function PageHeader({ participantCount }: { participantCount?: number }) {
  return (
    <header className="flex flex-col gap-0.5">
      <h1 className="text-[26px] font-extrabold tracking-tight">Ekonomi</h1>
      {participantCount !== undefined && (
        <p className="text-sm text-muted-foreground">
          {`${participantCount} ${participantCount === 1 ? 'person delar' : 'personer delar'}`}
        </p>
      )}
    </header>
  )
}

function MonthView({
  householdId,
  myMemberId,
  ym,
}: {
  householdId: string
  myMemberId: string
  ym: YearMonth
}) {
  const lookup = useMonthByYearMonth(householdId, ym)
  const members = useMembers(householdId)
  const month = lookup.status === 'found' ? lookup.month : undefined
  const namesPending = members.isPending && !members.error
  const [editingFoodBudget, setEditingFoodBudget] = useState(false)
  const navigate = useNavigate()
  const newMonth = useCreateLatestNextMonth(householdId)
  const createNewMonth = () =>
    newMonth.mutate(undefined, {
      onSuccess: (target) => navigate(paths.economyMonth(householdId, target)),
    })
  return (
    <div className="flex flex-col gap-4">
      <PageHeader participantCount={month?.participantIds.length} />
      <MonthHeader
        householdId={householdId}
        ym={ym}
        statusLabel={month && formatMonthStatus(month.status, month.settledAtUtc, ym)}
        actions={
          <>
            {month && (
              <MonthMenu
                householdId={householdId}
                month={month}
                onEditParticipants={() => setEditingFoodBudget(true)}
              />
            )}
            <AllMonthsToggle />
            <NewMonthButton pending={newMonth.isPending} onClick={createNewMonth} />
          </>
        }
      />
      <FormError error={newMonth.error} />
      {month && <CopiedFromNote householdId={householdId} month={month} />}
      {(lookup.status === 'loading' || (month && namesPending)) && <ListSkeleton />}
      {lookup.status === 'missing' && <MissingMonth householdId={householdId} ym={ym} />}
      {lookup.status === 'error' && <ErrorRetry error={lookup.error} onRetry={lookup.refetch} />}
      {month && members.error && !members.data && (
        <ErrorRetry error={members.error} onRetry={() => void members.refetch()} />
      )}
      {month && !namesPending && (
        <MonthContent
          householdId={householdId}
          members={members.data ?? []}
          memberNames={memberNameMap(members.data ?? [])}
          month={month}
          myMemberId={myMemberId}
        />
      )}
      {month && !namesPending && (
        <FoodBudgetSheet
          householdId={householdId}
          month={month}
          members={members.data ?? []}
          open={editingFoodBudget}
          onOpenChange={setEditingFoodBudget}
        />
      )}
    </div>
  )
}

function totalOf(entries: MonthEntryResponse[], memberId: string): number {
  return totalAmount(entries.filter((e) => e.memberId === memberId))
}

function MonthContent({
  householdId,
  members,
  memberNames,
  month,
  myMemberId,
}: {
  householdId: string
  members: MemberResponse[]
  memberNames: Map<string, string>
  month: MonthDetailResponse
  myMemberId: string
}) {
  const household = useCurrentHousehold()
  const editable = !isSettled(month.status)
  const membersById = new Map(members.map((m) => [m.id, m]))
  const canWrite = (memberId: string) =>
    canWriteEntry(household.memberId, household.role, membersById.get(memberId))
  const [sheet, setSheet] = useState<{ entry: MonthEntryResponse; open: boolean } | null>(null)
  const editExpense = (entry: MonthEntryResponse) => setSheet({ entry, open: true })

  const caller = month.participantIds.includes(myMemberId)
    ? { id: myMemberId, name: nameOf(memberNames, myMemberId) }
    : null
  // Every other participant, in the settlement's order (any the settlement lacks come last).
  const rank = (id: string) => {
    const i = month.settlement.members.findIndex((m) => m.memberId === id)
    return i < 0 ? month.settlement.members.length : i
  }
  const others = month.participantIds
    .filter((id) => id !== myMemberId)
    .sort((a, b) => rank(a) - rank(b))
    .map((id) => {
      const figures = month.settlement.members.find((m) => m.memberId === id)
      return {
        memberId: id,
        name: nameOf(memberNames, id, figures?.name),
        totalIncome: figures?.totalIncome ?? totalOf(month.incomes, id),
        totalExpenses: figures?.totalExpenses ?? totalOf(month.expenses, id),
      }
    })
  const writable = others.filter((m) => canWrite(m.memberId))
  const readOnly = others.filter((m) => !canWrite(m.memberId))

  return (
    <>
      <SettlementSummaryCard
        settlement={month.settlement}
        memberNames={memberNames}
        monthName={monthName(month.month)}
        myMemberId={myMemberId}
      />
      <FoodAccountCard householdId={householdId} month={month} editable={editable} />
      {caller && (
        <MemberMoneyCard
          householdId={householdId}
          month={month}
          member={caller}
          title="Dina pengar"
          expensesTitle="Dina utgifter"
          editable={editable}
          onEditExpense={editExpense}
        />
      )}
      {writable.map((m) => (
        <MemberMoneyCard
          key={m.memberId}
          householdId={householdId}
          month={month}
          member={{ id: m.memberId, name: m.name }}
          title={m.name}
          expensesTitle="Utgifter"
          editable={editable}
          onEditExpense={editExpense}
        />
      ))}
      <RestOfHouseholdCard members={readOnly} />
      {sheet && (
        <EntrySheet
          householdId={householdId}
          month={month}
          members={members}
          initial={{ kind: 'expense', entry: sheet.entry }}
          open={sheet.open}
          onOpenChange={(open) => setSheet((prev) => prev && { ...prev, open })}
        />
      )}
    </>
  )
}
