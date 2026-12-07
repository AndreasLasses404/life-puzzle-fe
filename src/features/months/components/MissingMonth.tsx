import { useState } from 'react'
import { formatYearMonth, monthName, type YearMonth } from '@/shared/domain/yearMonth'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { FormError } from '@/shared/ui/FormError'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'
import { useCreateNextMonth } from '../api/useCreateNextMonth'
import { useMonths } from '../api/useMonths'
import { isNextMonth } from '../domain/monthSelection'
import { CreateMonthForm } from './CreateMonthForm'

interface Props {
  householdId: string
  ym: YearMonth
}

export function MissingMonth({ householdId, ym }: Props) {
  const months = useMonths(householdId)
  const next = useCreateNextMonth(householdId, ym)
  const [creating, setCreating] = useState(false)

  if (creating)
    return <CreateMonthForm householdId={householdId} ym={ym} onCancel={() => setCreating(false)} />
  if (!months.data) {
    if (months.error)
      return <ErrorRetry error={months.error} onRetry={() => void months.refetch()} />
    return <Skeleton className="h-40 w-full" aria-label="Laddar" />
  }

  const canCopy = isNextMonth(months.data, ym)
  return (
    <div className="flex flex-col items-center gap-4 py-8">
      <p className="text-muted-foreground">{`${formatYearMonth(ym)} finns inte än`}</p>
      <Button
        disabled={next.isPending}
        onClick={() => (canCopy ? next.mutate() : setCreating(true))}
      >
        {`Skapa ${monthName(ym.month)}`}
      </Button>
      {canCopy && (
        <Button variant="outline" disabled={next.isPending} onClick={() => setCreating(true)}>
          Skapa tom månad
        </Button>
      )}
      <FormError error={next.error} />
    </div>
  )
}
