import { useState } from 'react'
import type { GroceryListResponse } from '@/shared/api/types'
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
import { useCompleteGroceryList } from '../api/useGroceryListMutations'

interface Props {
  householdId: string
  list: Pick<GroceryListResponse, 'id' | 'name'>
}

/** "Klar med handlingen": marks the list done after a confirmation. */
export function CompleteListButton({ householdId, list }: Props) {
  const [confirming, setConfirming] = useState(false)
  const complete = useCompleteGroceryList(householdId, list.id)

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={complete.isPending}
        onClick={() => setConfirming(true)}
      >
        Klar med handlingen
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Klar med handlingen?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Listan ${list.name} flyttas till Tidigare listor och kan inte längre ändras.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction onClick={() => complete.mutate()}>Klar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
