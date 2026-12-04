import { useNavigate } from 'react-router-dom'
import { NameSheet } from '@/features/households/components/NameSheet'
import { paths } from '@/shared/routes/paths'
import { useCreateGroceryList } from '../api/useGroceryListMutations'

interface Props {
  householdId: string
  open: boolean
  onCancel: () => void
}

/** Creates a list and opens it; navigating there closes the sheet. */
export function NewGroceryListSheet({ householdId, open, onCancel }: Props) {
  const navigate = useNavigate()
  const create = useCreateGroceryList(householdId)
  return (
    <NameSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
      title="Ny lista"
      maxLength={100}
      closeOnSave={false}
      onSave={async (name) => {
        const created = await create.mutateAsync(name)
        // Replace the `?ny=1` entry, so Back does not reopen the sheet.
        await navigate(paths.groceryList(householdId, created.id), { replace: true })
      }}
    />
  )
}
