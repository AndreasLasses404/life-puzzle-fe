import { useState } from 'react'
import { formatYearMonth, monthName, type YearMonth } from '@/shared/domain/yearMonth'
import { Button } from '@/shared/ui/button'
import { CreateMonthForm } from './CreateMonthForm'

interface Props {
  householdId: string
  ym: YearMonth
}

export function MissingMonth({ householdId, ym }: Props) {
  const [creating, setCreating] = useState(false)
  if (creating)
    return <CreateMonthForm householdId={householdId} ym={ym} onCancel={() => setCreating(false)} />
  return (
    <div className="flex flex-col items-center gap-4 py-8">
      <p className="text-muted-foreground">{`${formatYearMonth(ym)} finns inte än`}</p>
      <Button onClick={() => setCreating(true)}>{`Skapa ${monthName(ym.month)}`}</Button>
    </div>
  )
}
