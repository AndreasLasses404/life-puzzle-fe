import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useLocation } from 'react-router-dom'
import { household } from '@/test/msw/fixtures'
import { mockHouseholdData } from '@/test/msw/layoutHandlers'
import { renderWithProviders } from '@/test/renderWithProviders'
import { CurrentHouseholdContext } from '../CurrentHouseholdContext'
import { AccountCard } from './AccountCard'

const second = { ...household, id: '99999999-9999-4999-8999-999999999999', name: 'Stugan' }

function Probe() {
  return <p data-testid="location">{useLocation().pathname}</p>
}

function renderCard(auth = {}) {
  return renderWithProviders(
    <CurrentHouseholdContext.Provider value={household}>
      <AccountCard />
      <Probe />
    </CurrentHouseholdContext.Provider>,
    { auth, route: `/hushall/${household.id}/installningar` },
  )
}

describe('AccountCard', () => {
  it('switches to another household', async () => {
    mockHouseholdData({ households: [household, second] })
    renderCard()
    await userEvent.click(await screen.findByRole('button', { name: household.name }))
    expect(await screen.findByRole('menuitem', { name: household.name })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await userEvent.click(screen.getByRole('menuitem', { name: 'Stugan' }))
    expect(screen.getByTestId('location')).toHaveTextContent(`/hushall/${second.id}`)
  })

  it('shows who is signed in and signs out', async () => {
    mockHouseholdData()
    const signOut = vi.fn().mockResolvedValue(undefined)
    renderCard({ signOut })
    expect(screen.getByText('Erik')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Logga ut' }))
    expect(signOut).toHaveBeenCalledOnce()
  })
})
