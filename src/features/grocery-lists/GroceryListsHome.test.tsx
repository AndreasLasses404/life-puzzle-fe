import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useParams } from 'react-router-dom'
import { HouseholdLayout } from '@/features/households/HouseholdLayout'
import { groceryListIca, groceryListIcaDetail, groceryListSystemet, ids } from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { renderWithProviders } from '@/test/renderWithProviders'
import { GroceryListsHome } from './GroceryListsHome'
import { GroceryListsLayout } from './GroceryListsLayout'
import { setLastGroceryListId } from './lastGroceryList'

function ListProbe() {
  return <p>{`list ${useParams().listId ?? ''}`}</p>
}

const routes = [
  {
    path: '/hushall/:householdId',
    element: <HouseholdLayout />,
    children: [
      {
        path: 'inkopslistor',
        element: <GroceryListsLayout />,
        children: [
          { index: true, element: <GroceryListsHome /> },
          { path: ':listId', element: <ListProbe /> },
        ],
      },
    ],
  },
]

const systemetDetail = { ...groceryListSystemet, items: [] }

function render(route = `/hushall/${ids.household}/inkopslistor`) {
  return renderWithProviders(null, { routes, route })
}

describe('GroceryListsHome', () => {
  beforeEach(() => {
    localStorage.clear()
    mockHouseholdData()
  })

  it('redirects to the last used list', async () => {
    mockGroceryData([groceryListIcaDetail, systemetDetail])
    setLastGroceryListId(ids.household, groceryListSystemet.id)
    render()
    expect(await screen.findByText(`list ${groceryListSystemet.id}`)).toBeInTheDocument()
  })

  it('falls back to the newest list when the stored one is gone', async () => {
    mockGroceryData([systemetDetail, groceryListIcaDetail])
    setLastGroceryListId(ids.household, 'deleted-list')
    render()
    expect(await screen.findByText(`list ${groceryListIca.id}`)).toBeInTheDocument()
  })

  it('shows the empty state and creates a list', async () => {
    const store = mockGroceryData([])
    render()
    expect(await screen.findByRole('heading', { name: 'Inga inköpslistor än' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Skapa lista' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ny lista' })
    await userEvent.type(within(dialog).getByLabelText('Namn'), 'ICA')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    expect(await screen.findByText(`list ${store[0].id}`)).toBeInTheDocument()
    expect(store.map((l) => l.name)).toEqual(['ICA'])
    expect(screen.queryByRole('dialog', { name: 'Ny lista' })).not.toBeInTheDocument()
  })
})
