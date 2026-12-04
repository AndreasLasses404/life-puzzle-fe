import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { NameSheet } from '@/features/households/components/NameSheet'
import type { GroceryListResponse } from '@/shared/api/types'
import { paths } from '@/shared/routes/paths'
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
import { groceryListKeys } from '../api/groceryListKeys'
import { useDeleteGroceryList, useRenameGroceryList } from '../api/useGroceryListMutations'

interface Props {
  householdId: string
  list: Pick<GroceryListResponse, 'id' | 'name'>
}

/** ⋯ menu of a list: rename, delete (after confirming). */
export function GroceryListMenu({ householdId, list }: Props) {
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const rename = useRenameGroceryList(householdId, list.id)
  const remove = useDeleteGroceryList(householdId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  function deleteList() {
    remove.mutate(list.id, {
      onSuccess: async () => {
        // Leave first: the open page would otherwise see the 404 and announce a remote delete.
        await navigate(paths.groceryLists(householdId), { replace: true })
        queryClient.removeQueries({ queryKey: groceryListKeys.detail(householdId, list.id) })
      },
    })
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="Fler val för listan">
            ⋯
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setRenaming(true)}>Byt namn</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            Ta bort lista
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NameSheet
        open={renaming}
        onOpenChange={setRenaming}
        title="Byt namn"
        initialName={list.name}
        maxLength={100}
        onSave={(name) => rename.mutateAsync(name)}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ta bort lista?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Listan ${list.name} och alla varor i den tas bort.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={deleteList}>
              Ta bort
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
