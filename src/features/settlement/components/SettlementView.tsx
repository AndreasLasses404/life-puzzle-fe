import type { SettlementResponse } from '@/shared/api/types'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { nameOf } from '@/features/members/memberNames'
import { SettlementSummaryCard } from './SettlementSummaryCard'

interface Props {
  settlement: SettlementResponse
  memberNames: Map<string, string>
  /** Lower-case month name, e.g. "december". */
  monthName: string
  /** The signed-in caller's member: their card comes first, headed "Dina pengar". */
  myMemberId?: string
}

function Row({ label, value }: { label: string; value: number }) {
  const formatMoney = useFormatMoney()
  return (
    <div className="flex justify-between text-sm">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{formatMoney(value)}</dd>
    </div>
  )
}

/** The month's settlement: the summary card, then each member's figures (the caller's first). */
export function SettlementView({ settlement, memberNames, monthName, myMemberId }: Props) {
  // Stable partition: the caller's card first, everyone else in their original order.
  const members = [
    ...settlement.members.filter((m) => m.memberId === myMemberId),
    ...settlement.members.filter((m) => m.memberId !== myMemberId),
  ]
  return (
    <div className="flex flex-col gap-3">
      <SettlementSummaryCard
        settlement={settlement}
        memberNames={memberNames}
        monthName={monthName}
        myMemberId={myMemberId}
      />
      {members.map((m) => {
        const name =
          m.memberId === myMemberId ? 'Dina pengar' : nameOf(memberNames, m.memberId, m.name)
        return (
          <section
            key={m.memberId}
            role="group"
            aria-label={name}
            className="flex flex-col gap-2 rounded-[20px] bg-card px-[18px] py-4"
          >
            <h3 className="font-bold">{name}</h3>
            <dl className="flex flex-col gap-1.5">
              <Row label="Inkomster" value={m.totalIncome} />
              <Row label="Utgifter" value={m.totalExpenses} />
              <Row label="Till matkontot" value={m.foodAccountTransfer} />
              <Row label="Kvar" value={m.leftOver} />
              <Row label="Kvar efter överföringar" value={m.leftOverAfterTransfers} />
            </dl>
          </section>
        )
      })}
    </div>
  )
}
