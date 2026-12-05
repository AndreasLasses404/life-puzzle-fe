import type { SettlementResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { nameOf } from '@/features/members/memberNames'
import { SettlementSummaryCard } from './SettlementSummaryCard'

interface Props {
  settlement: SettlementResponse
  memberNames: Map<string, string>
  /** Lower-case month name, e.g. "december". */
  monthName: string
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-sm">
      <dt>{label}</dt>
      <dd className="font-semibold tabular-nums">{formatSek(value)}</dd>
    </div>
  )
}

/** The month's settlement: the summary card, then each member's figures. */
export function SettlementView({ settlement, memberNames, monthName }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <SettlementSummaryCard
        settlement={settlement}
        memberNames={memberNames}
        monthName={monthName}
      />
      {settlement.members.map((m) => {
        const name = nameOf(memberNames, m.memberId, m.name)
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
