import { useFormatMoney } from '@/features/households/useFormatMoney'

interface Props {
  foodBudget: number
  perPerson: number
  /** Without it the line is plain text, e.g. on a settled month. */
  onClick?: () => void
}

export function FoodBudgetLine({ foodBudget, perPerson, onClick }: Props) {
  const formatMoney = useFormatMoney()
  const text = `Matbudget ${formatMoney(foodBudget)} · ${formatMoney(perPerson)} per person`
  if (!onClick) return <span className="text-sm text-muted-foreground">{text}</span>
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-sm text-muted-foreground hover:text-foreground"
    >
      {text}
    </button>
  )
}
