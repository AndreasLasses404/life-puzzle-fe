import type { SettlementResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { UNKNOWN_MEMBER } from '../memberNames'

interface Props {
  settlement: SettlementResponse
  memberNames: Map<string, string>
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between text-sm">
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatSek(value)}</dd>
    </div>
  )
}

export function SettlementView({ settlement, memberNames }: Props) {
  const nameOf = (id: string, fallback?: string) =>
    memberNames.get(id) ?? fallback ?? UNKNOWN_MEMBER
  return (
    <div className="flex flex-col gap-4">
      {settlement.members.map((m) => {
        const name = nameOf(m.memberId, m.name)
        return (
          <section
            key={m.memberId}
            role="group"
            aria-label={name}
            className="flex flex-col gap-1 rounded-md border p-3"
          >
            <h3 className="font-medium">{name}</h3>
            <dl className="flex flex-col gap-1">
              <Row label="Inkomster" value={m.totalIncome} />
              <Row label="Utgifter" value={m.totalExpenses} />
              <Row label="Till matkontot" value={m.foodAccountTransfer} />
              <Row label="Kvar" value={m.leftOver} />
              <Row label="Kvar efter överföringar" value={m.leftOverAfterTransfers} />
            </dl>
          </section>
        )
      })}
      <section className="flex flex-col gap-1">
        <h3 className="font-medium">Överföringar</h3>
        {settlement.transfers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Alla är jämnt</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {settlement.transfers.map((t) => (
              <li key={`${t.fromMemberId}-${t.toMemberId}`} className="flex justify-between">
                <span>{`${nameOf(t.fromMemberId)} → ${nameOf(t.toMemberId)}`}</span>
                <span className="tabular-nums">{formatSek(t.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="flex justify-between text-sm">
        <span>Matandel per person</span>
        <span className="tabular-nums">{formatSek(settlement.foodSharePerMember)}</span>
      </div>
    </div>
  )
}
