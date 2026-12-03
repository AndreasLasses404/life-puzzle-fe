import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage } from '@/shared/i18n/errorMessages'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useDeleteHousehold } from '../api/useHouseholdMutations'

interface Props {
  householdId: string
  householdName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeleteHouseholdDialog({ householdId, householdName, open, onOpenChange }: Props) {
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<unknown>(null)
  const remove = useDeleteHousehold(householdId)

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTyped('')
      setError(null)
    }
    onOpenChange(next)
  }

  function confirm() {
    setError(null)
    remove.mutate(undefined, {
      onSuccess: () => void navigate('/'),
      onError: setError,
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ta bort hushåll?</AlertDialogTitle>
          <AlertDialogDescription>
            Allt i hushållet tas bort, även alla månader. Skriv hushållets namn för att bekräfta.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor="confirm-household-name">Hushållets namn</Label>
          <Input
            id="confirm-household-name"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        {error !== null && (
          <p role="alert" className="text-destructive text-sm">
            {errorMessage(error)}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Avbryt</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={typed.trim() !== householdName || remove.isPending}
            onClick={confirm}
          >
            Ta bort hushåll
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
