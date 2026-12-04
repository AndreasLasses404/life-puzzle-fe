import { formatSek } from '@/shared/domain/money'

interface Props {
  foodBudget: number
  perPerson: number
  onClick?: () => void
}

export function FoodBudgetLine({ foodBudget, perPerson, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-sm text-muted-foreground hover:text-foreground"
    >
      {`Matbudget ${formatSek(foodBudget)} · ${formatSek(perPerson)} per person`}
    </button>
  )
}
