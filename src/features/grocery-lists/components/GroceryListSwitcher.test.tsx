import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNavigate, useParams } from 'react-router-dom'
import { HouseholdLayout } from '@/features/households/HouseholdLayout'
import { groceryListIca, groceryListIcaDetail, groceryListSystemet, ids } from '@/test/msw/fixtures'
import { mockGroceryData } from '@/test/msw/groceryHandlers'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { renderWithProviders } from '@/test/renderWithProviders'
import { GroceryListsLayout } from '../GroceryListsLayout'
import { GroceryListPage } from '../GroceryListPage'

function ListProbe() {
  const navigate = useNavigate()
  return (
    <>
      <p>{`list ${useParams().listId ?? ''}`}</p>
      <button onClick={() => void navigate(-1)}>Bakåt</button>
      <GroceryListPage />
    </>
  )
}

const routes = [
  {
    path: '/hushall/:householdId',
    element: <HouseholdLayout />,
    children: [
      {
        path: 'inkopslistor',
        element: <GroceryListsLayout />,
        children: [{ path: ':listId', element: <ListProbe /> }],
      },
    ],
  },
]

const route = `/hushall/${ids.household}/inkopslistor/${ids.groceryListIca}`

describe('GroceryListSwitcher', () => {
  beforeEach(() => {
    mockHouseholdData()
    mockGroceryData([{ ...groceryListSystemet, items: [] }, groceryListIcaDetail])
  })

  it('lists newest first with the open one current', async () => {
    renderWithProviders(null, { routes, route })
    await userEvent.click(await screen.findByRole('button', { name: 'Byt lista, nu ICA' }))
    const items = await screen.findAllByRole('menuitem')
    expect(items.map((i) => i.textContent)).toEqual(['ICA', 'Systemet', '+ Ny lista'])
    expect(items[0]).toHaveAttribute('aria-current', 'true')
    expect(items[1]).toHaveAttribute(
      'href',
      `/hushall/${ids.household}/inkopslistor/${groceryListSystemet.id}`,
    )
  })

  it('+ Ny lista opens the sheet on the same list', async () => {
    renderWithProviders(null, { routes, route })
    await userEvent.click(await screen.findByRole('button', { name: 'Byt lista, nu ICA' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: '+ Ny lista' }))
    expect(await screen.findByRole('dialog', { name: 'Ny lista' })).toBeInTheDocument()
    expect(screen.getByText(`list ${groceryListIca.id}`)).toBeInTheDocument()
  })

  it('Back after creating a list does not reopen the sheet', async () => {
    renderWithProviders(null, { routes, route })
    await userEvent.click(await screen.findByRole('button', { name: 'Byt lista, nu ICA' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: '+ Ny lista' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ny lista' })
    await userEvent.type(within(dialog).getByLabelText('Namn'), 'Helgen')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    await waitFor(() =>
      expect(screen.queryByText(`list ${groceryListIca.id}`)).not.toBeInTheDocument(),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Bakåt' }))
    expect(await screen.findByText(`list ${groceryListIca.id}`)).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Ny lista' })).not.toBeInTheDocument()
  })

  it('rejects a 101-char name with Högst 100 tecken', async () => {
    renderWithProviders(null, { routes, route: `${route}?ny=1` })
    const dialog = await screen.findByRole('dialog', { name: 'Ny lista' })
    await userEvent.type(within(dialog).getByLabelText('Namn'), 'x'.repeat(101))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Spara' }))
    expect(await within(dialog).findByText('Högst 100 tecken')).toBeInTheDocument()
  })
})
