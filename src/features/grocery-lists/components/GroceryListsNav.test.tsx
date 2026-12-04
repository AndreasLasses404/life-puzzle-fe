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

function ListProbe() {
  const navigate = useNavigate()
  return (
    <>
      <p>{`list ${useParams().listId ?? ''}`}</p>
      <button onClick={() => void navigate(-1)}>Bakåt</button>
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

describe('GroceryListsNav', () => {
  beforeEach(() => {
    mockHouseholdData()
    mockGroceryData([{ ...groceryListSystemet, items: [] }, groceryListIcaDetail])
  })

  it('lists newest first with the open one current', async () => {
    renderWithProviders(null, { routes, route })
    const nav = await screen.findByRole('navigation', { hidden: true, name: 'Hushåll' })
    await within(nav).findByRole('link', { name: 'ICA', hidden: true })
    const names = within(nav)
      .getAllByRole('link', { hidden: true })
      .map((l) => l.textContent)
    expect(names).toEqual([
      'Ekonomi',
      'Inköpslista',
      'ICA',
      'Systemet',
      '+ Ny lista',
      'Inställningar',
    ])
    const inkopslista = within(nav).getByRole('link', { name: 'Inköpslista', hidden: true })
    expect(inkopslista).toHaveAttribute('aria-current', 'true')
    expect(within(nav).getByRole('link', { name: 'ICA', hidden: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: 'Systemet', hidden: true })).toHaveAttribute(
      'href',
      `/hushall/${ids.household}/inkopslistor/${groceryListSystemet.id}`,
    )
  })

  it('+ Ny lista in the burger menu opens the sheet and closes the drawer', async () => {
    renderWithProviders(null, { routes, route })
    const header = await screen.findByRole('banner')
    await userEvent.click(within(header).getByRole('button', { name: 'Öppna meny' }))
    const drawer = await screen.findByRole('dialog', { name: 'Meny' })
    await userEvent.click(await within(drawer).findByRole('link', { name: '+ Ny lista' }))
    expect(await screen.findByRole('dialog', { name: 'Ny lista' })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Meny' })).not.toBeInTheDocument(),
    )
    expect(screen.getByText(`list ${groceryListIca.id}`)).toBeInTheDocument()
  })

  it('Back after creating a list does not reopen the sheet', async () => {
    renderWithProviders(null, { routes, route })
    const nav = await screen.findByRole('navigation', { hidden: true, name: 'Hushåll' })
    await userEvent.click(
      await within(nav).findByRole('link', { name: '+ Ny lista', hidden: true }),
    )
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
