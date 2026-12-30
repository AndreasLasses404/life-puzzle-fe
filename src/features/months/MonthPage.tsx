import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { EntryList } from '@/features/entries/components/EntryList'
import { canWriteEntry } from '@/features/entries/domain/entryWriteAccess'
import { EntrySheet, type EntrySheetInitial } from '@/features/entries/components/EntrySheet'
import type { EntryKind } from '@/features/entries/entryKind'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap } from '@/features/members/memberNames'
import { SettlementView } from '@/features/settlement/components/SettlementView'
import { TransferStrip } from '@/features/settlement/components/TransferStrip'
import type { MemberResponse, MonthDetailResponse } from '@/shared/api/types'
import {
  currentYearMonth,
  fromRouteParam,
  monthName,
  toRouteParam,
  type YearMonth,
} from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { FormError } from '@/shared/ui/FormError'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { useCreateLatestNextMonth } from './api/useCreateNextMonth'
import { useMonthByYearMonth } from './api/useMonthByYearMonth'
import { CopiedFromNote } from './components/CopiedFromNote'
import { NewMonthButton } from './components/NewMonthButton'
import { FoodBudgetLine } from './components/FoodBudgetLine'
import { useAllMonthsView } from './allMonthsView'
import { AllMonthsToggle } from './components/AllMonthsToggle'
import { FoodBudgetSheet } from './components/FoodBudgetSheet'
import { MissingMonth } from './components/MissingMonth'
import { MonthHeader } from './components/MonthHeader'
import { MonthHistoryList } from './components/MonthHistoryList'
import { MonthMenu } from './components/MonthMenu'
import { formatMonthStatus, isSettled } from './domain/monthStatus'

type TabValue = 'utgifter' | 'inkomster' | 'avrakning'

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
      <MonthHeader
        householdId={householdId}
        ym={ym}
        statusLabel={month && formatMonthStatus(month.status, month.settledAtUtc, ym)}
        actions={
          <>
            {month && <MonthMenu householdId={householdId} month={month} />}
            <AllMonthsToggle />
            <NewMonthButton pending={newMonth.isPending} onClick={createNewMonth} />
          </>
        }
      >
        {month && (
          <FoodBudgetLine
            foodBudget={month.foodBudget}
            perPerson={month.settlement.foodSharePerMember}
            onClick={isSettled(month.status) ? undefined : () => setEditingFoodBudget(true)}
          />
        )}
      </MonthHeader>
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
  const [tab, setTab] = useState<TabValue>('utgifter')
  const membersById = new Map(members.map((m) => [m.id, m]))
  const canWrite = (memberId: string) =>
    canWriteEntry(household.memberId, household.role, membersById.get(memberId))
  const canAdd = month.participantIds.some(canWrite)
  const [sheet, setSheet] = useState<{ initial: EntrySheetInitial; open: boolean } | null>(null)
  const openSheet = (initial: EntrySheetInitial) => setSheet({ initial, open: true })
  const add = (kind: EntryKind) => () => openSheet({ kind })
  const expenses = (
    <EntryList
      entries={month.expenses}
      memberNames={memberNames}
      emptyText="Inga utgifter än"
      onSelect={editable ? (entry) => openSheet({ kind: 'expense', entry }) : undefined}
      canSelect={(entry) => canWrite(entry.memberId)}
    />
  )
  const incomes = (
    <EntryList
      entries={month.incomes}
      memberNames={memberNames}
      emptyText="Inga inkomster än"
      onSelect={editable ? (entry) => openSheet({ kind: 'income', entry }) : undefined}
      canSelect={(entry) => canWrite(entry.memberId)}
    />
  )
  const settlement = (
    <SettlementView
      settlement={month.settlement}
      memberNames={memberNames}
      monthName={monthName(month.month)}
      myMemberId={myMemberId}
    />
  )

  return (
    <>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)}>
        <TabsList className="h-auto w-full rounded-[14px] bg-secondary p-1">
          <TabsTrigger value="utgifter">Utgifter</TabsTrigger>
          <TabsTrigger value="inkomster">Inkomster</TabsTrigger>
          <TabsTrigger value="avrakning">Avräkning</TabsTrigger>
        </TabsList>
        {/* Room for the pinned strip and the add button below the last row. */}
        <div className="pb-48">
          <TabsContent value="utgifter" aria-label="Utgifter">
            {expenses}
          </TabsContent>
          <TabsContent value="inkomster" aria-label="Inkomster">
            {incomes}
          </TabsContent>
          <TabsContent value="avrakning" aria-label="Avräkning">
            {settlement}
          </TabsContent>
        </div>
        <div className="pointer-events-none fixed inset-x-0 bottom-(--bottom-nav-h) mx-auto flex max-w-md flex-col items-end gap-3">
          {editable && canAdd && (
            <Button
              type="button"
              size="icon"
              aria-label="Lägg till"
              onClick={add(tab === 'inkomster' ? 'income' : 'expense')}
              className="pointer-events-auto mr-4 size-14 rounded-full text-2xl shadow-lg"
            >
              +
            </Button>
          )}
          <div className="pointer-events-auto w-full px-5 pb-6">
            <TransferStrip
              transfers={month.settlement.transfers}
              memberNames={memberNames}
              onOpen={() => setTab('avrakning')}
              myMemberId={myMemberId}
            />
          </div>
        </div>
      </Tabs>
      {sheet && (
        <EntrySheet
          householdId={householdId}
          month={month}
          members={members}
          initial={sheet.initial}
          open={sheet.open}
          onOpenChange={(open) => setSheet((prev) => prev && { ...prev, open })}
        />
      )}
    </>
  )
}
