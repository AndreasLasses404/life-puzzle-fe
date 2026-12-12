import { useId } from 'react'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { incomeSplit, type MemberSettlement, type SplitKey } from '../incomeSplit'

const swatch: Record<SplitKey, string> = {
  expenses: 'bg-split-expenses',
  food: 'bg-split-food',
  left: 'bg-split-left',
}

/** How the caller's income for the month splits into expenses, food account and what is left. */
export function IncomeSplitCard({ member }: { member: MemberSettlement }) {
  const formatMoney = useFormatMoney()
  const headingId = useId()
  const parts = incomeSplit(member)
  if (!parts) return null
  const income = formatMoney(member.totalIncome)
  const [expenses, food, left] = parts
  const barLabel =
    `Inkomst ${income}: utgifter ${formatMoney(expenses.amount)}, ` +
    `matkonto ${formatMoney(food.amount)}, kvar ${formatMoney(left.amount)}`
  const visible = parts.filter((p) => p.barFraction > 0)

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-[20px] bg-card p-[18px] text-foreground"
    >
      <div className="flex items-baseline justify-between">
        <h2 id={headingId} className="text-base font-bold">
          Vart din inkomst går
        </h2>
        <span className="text-[13px] text-muted-foreground tabular-nums">{income}</span>
      </div>
      <div role="img" aria-label={barLabel} className="flex h-3.5 gap-0.5">
        {visible.map((p, i) => (
          <span
            key={p.key}
            data-testid={`split-${p.key}`}
            className={`${swatch[p.key]} ${i === 0 ? 'rounded-l' : ''} ${
              i === visible.length - 1 ? 'rounded-r' : ''
            }`}
            style={{ width: `${p.barFraction * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5 text-[13px]">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span aria-hidden className={`size-2.5 rounded-[3px] ${swatch[p.key]}`} />
            <span className="flex-1">{p.label}</span>
            <b className="tabular-nums">{formatMoney(p.amount)}</b>
            <span className="w-10 text-right text-muted-foreground tabular-nums">{`${p.percent} %`}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
