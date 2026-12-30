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
import { useSetMonthStatus } from '../api/useSetMonthStatus'
import { isSettled, MonthStatus } from '../domain/monthStatus'

interface Props {
  householdId: string
  month: Pick<MonthDetailResponse, 'id' | 'year' | 'month' | 'status'>
  /** Opens the sheet that edits the month's participants. */
  onEditParticipants: () => void
}

export function MonthMenu({ householdId, month, onEditParticipants }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [settling, setSettling] = useState(false)
  const deleteMonth = useDeleteMonth(householdId)
  const setStatus = useSetMonthStatus(householdId, month.id)
  const settled = isSettled(month.status)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Fler val för månaden">
            ⋯
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {settled ? (
            <DropdownMenuItem onSelect={() => setStatus.mutate(MonthStatus.Open)}>
              Öppna igen
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem onSelect={onEditParticipants}>Deltagare…</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setSettling(true)}>
                Markera som avräknad
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                Ta bort månad
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={settling} onOpenChange={setSettling}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Markera som avräknad?</AlertDialogTitle>
            <AlertDialogDescription>
              {`${formatYearMonth(month)} låses och kan inte ändras förrän du öppnar den igen.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction onClick={() => setStatus.mutate(MonthStatus.Settled)}>
              Markera som avräknad
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
