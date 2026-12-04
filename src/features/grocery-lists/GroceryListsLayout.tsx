import { Outlet, useSearchParams } from 'react-router-dom'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { NewGroceryListSheet } from './components/NewGroceryListSheet'
import { NEW_LIST_PARAM } from './newListParam'
import { GroceryRealtimeStatusContext } from './realtime/GroceryRealtimeStatusContext'
import { useGroceryRealtime } from './realtime/useGroceryRealtime'

/** The Inköpslista section: owns the live connection and the "Ny lista" sheet. */
export function GroceryListsLayout() {
  const { id } = useCurrentHousehold()
  return <GroceryListsSection key={id} householdId={id} />
}

function GroceryListsSection({ householdId }: { householdId: string }) {
  const status = useGroceryRealtime(householdId)
  const [searchParams, setSearchParams] = useSearchParams()

  function closeNewList() {
    setSearchParams(
      (params) => {
        params.delete(NEW_LIST_PARAM)
        return params
      },
      { replace: true },
    )
  }

  return (
    <GroceryRealtimeStatusContext.Provider value={status}>
      <Outlet />
      <NewGroceryListSheet
        householdId={householdId}
        open={searchParams.has(NEW_LIST_PARAM)}
        onCancel={closeNewList}
      />
    </GroceryRealtimeStatusContext.Provider>
  )
}
