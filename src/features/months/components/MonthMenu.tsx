import { useState } from 'react'
import type { MonthDetailResponse } from '@/shared/api/types'
import { formatYearMonth } from '@/shared/domain/yearMonth'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { useDeleteMonth } from '../api/useDeleteMonth'

interface Props {
  householdId: string
  month: Pick<MonthDetailResponse, 'id' | 'year' | 'month'>
}

export function MonthMenu({ householdId, month }: Props) {
  const [confirming, setConfirming] = useState(false)
  const deleteMonth = useDeleteMonth(householdId)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Fler val för månaden">
            ⋯
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            Ta bort månad
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ta bort månad?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Alla inkomster och utgifter i ${formatYearMonth(month)} tas bort.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => deleteMonth.mutate(month.id)}>
              Ta bort
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
