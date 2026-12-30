import { useFormatMoney } from '@/features/households/useFormatMoney'

export interface RestMember {
  memberId: string
  name: string
  totalIncome: number
  totalExpenses: number
}

/** The participants the caller cannot write for: their totals only, nothing to tap. */
export function RestOfHouseholdCard({ members }: { members: RestMember[] }) {
  const formatMoney = useFormatMoney()
  if (members.length === 0) return null
  return (
    <section
      aria-label="Resten av hushållet"
      className="flex flex-col gap-3 rounded-[20px] bg-card px-[18px] py-4"
    >
      <h2 className="text-base font-bold">Resten av hushållet</h2>
      <ul className="flex flex-col gap-3">
        {members.map((m) => (
          <li key={m.memberId} className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-[34px] flex-none items-center justify-center rounded-full bg-muted text-[13px] font-bold text-muted-foreground"
            >
              {m.name.charAt(0).toUpperCase()}
            </span>
            <div className="flex-1">
              <div className="text-sm font-semibold">{m.name}</div>
              <div className="text-xs text-muted-foreground">
                {`Inkomst ${formatMoney(m.totalIncome)} · Utgifter ${formatMoney(m.totalExpenses)}`}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Var och en lägger in sina egna inkomster och utgifter från sitt konto.
      </p>
    </section>
  )
}
