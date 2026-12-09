import { Outlet, useSearchParams } from 'react-router-dom'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { NewGroceryListSheet } from './components/NewGroceryListSheet'
import { NEW_LIST_PARAM } from './newListParam'

/** The Inköpslista section: owns the "Ny lista" sheet (the live connection is the household's). */
export function GroceryListsLayout() {
  const { id: householdId } = useCurrentHousehold()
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
    <>
      <Outlet />
      <NewGroceryListSheet
        key={householdId}
        householdId={householdId}
        open={searchParams.has(NEW_LIST_PARAM)}
        onCancel={closeNewList}
      />
    </>
  )
}
