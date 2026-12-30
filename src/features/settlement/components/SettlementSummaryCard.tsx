import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ShoppingCart } from 'lucide-react'
import { nameOf } from '@/features/members/memberNames'
import type { SettlementResponse } from '@/shared/api/types'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { equalLeftOver } from '../domain/equalLeftOver'
import { transferLabel } from '../transferLabel'

interface Props {
  settlement: SettlementResponse
  memberNames: Map<string, string>
  /** Lower-case month name, e.g. "december". */
  monthName: string
  /** Makes the whole card a link, e.g. from Home to the month. */
  to?: string
  /** The signed-in caller's member; their transfers read "X skickar dig" / "Du skickar till X". */
  myMemberId?: string
  /** The month's status text (e.g. "Öppen"), shown as a small pill. */
  statusLabel?: string
}

const cardClass = 'block rounded-[20px] bg-hero p-[18px] text-white'

/** The month in one card: what everyone keeps, who sends whom what, and the food account share. */
export function SettlementSummaryCard({
  settlement,
  memberNames,
  monthName,
  to,
  myMemberId,
  statusLabel,
}: Props) {
  const formatMoney = useFormatMoney()
  const keeps = equalLeftOver(settlement)
  // The settlement carries each member's name, so transfers read right even before (or without) the members list.
  const name = (id: string) =>
    nameOf(memberNames, id, settlement.members.find((m) => m.memberId === id)?.name)
  const content = (
    <>
      {statusLabel ? (
        <div className="flex items-start justify-between gap-2">
          <span className="text-sm text-hero-muted">{`Alla behåller i ${monthName}`}</span>
          <span className="rounded-full bg-hero-inset px-2.5 py-0.5 text-xs font-semibold">
            {statusLabel}
          </span>
        </div>
      ) : (
        <span className="text-sm text-hero-muted">{`Alla behåller i ${monthName}`}</span>
      )}
      {keeps !== null && (
        <p className="mt-1 text-[30px] font-extrabold tracking-tight tabular-nums">
          {formatMoney(keeps)}
        </p>
      )}
      <ul className="mt-3.5 flex flex-col gap-2">
        {settlement.transfers.length === 0 ? (
          <Row>Redan jämnt, ingen överföring mellan er</Row>
        ) : (
          settlement.transfers.map((t) => {
            const label = transferLabel(t, name, myMemberId)
            return (
              <Row
                key={`${t.fromMemberId}-${t.toMemberId}`}
                label={label}
                icon={<ArrowRight aria-hidden className="size-[18px] text-gold" />}
                amount={t.amount}
              />
            )
          })
        )}
        <Row
          label="Alla skickar till matkontot"
          icon={<ShoppingCart aria-hidden className="size-[18px] text-gold" />}
          amount={settlement.foodSharePerMember}
        />
      </ul>
    </>
  )
  return to ? (
    <Link to={to} className={cardClass}>
      {content}
    </Link>
  ) : (
    <section aria-label={`Alla behåller i ${monthName}`} className={cardClass}>
      {content}
    </section>
  )
}

function Row({
  label,
  icon,
  amount,
  children,
}: {
  label?: string
  icon?: ReactNode
  amount?: number
  children?: ReactNode
}) {
  const formatMoney = useFormatMoney()
  return (
    <li className="flex items-center gap-2.5 rounded-xl bg-hero-inset px-3 py-2.5 text-sm">
      {icon}
      <span className="flex-1">{label ?? children}</span>
      {amount !== undefined && <b className="text-gold tabular-nums">{formatMoney(amount)}</b>}
    </li>
  )
}
