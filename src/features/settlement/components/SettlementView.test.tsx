import { screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { CurrentHouseholdContext } from '@/features/households/CurrentHouseholdContext'
import type { SettlementResponse } from '@/shared/api/types'
import { household } from '@/test/msw/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SettlementView } from './SettlementView'

const member = (memberId: string, name: string) => ({
  memberId,
  name,
  totalIncome: 0,
  totalExpenses: 0,
  foodAccountTransfer: 3000,
  leftOver: 0,
  leftOverAfterTransfers: 0,
})

const settlement: SettlementResponse = {
  foodSharePerMember: 3000,
  members: [member('a', 'Alex'), member('m', 'Mira'), member('k', 'Kim')],
  transfers: [{ fromMemberId: 'm', toMemberId: 'a', amount: 100 }],
}
const names = new Map([
  ['a', 'Alex'],
  ['m', 'Mira'],
  ['k', 'Kim'],
])

const cardLabels = () => screen.getAllByRole('group').map((c) => c.getAttribute('aria-label'))

function render(ui: ReactElement, currentHousehold = household) {
  return renderWithProviders(
    <CurrentHouseholdContext.Provider value={currentHousehold}>
      {ui}
    </CurrentHouseholdContext.Provider>,
  )
}

describe('SettlementView', () => {
  it('shows the caller\'s card first as "Dina pengar", others keep name and order', () => {
    render(
      <SettlementView
        settlement={settlement}
        memberNames={names}
        monthName="december"
        myMemberId="m"
      />,
    )
    expect(cardLabels()).toEqual(['Dina pengar', 'Alex', 'Kim'])
    expect(screen.getByRole('heading', { name: 'Dina pengar' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Mira' })).toBeNull()
    expect(screen.getByText('Du skickar till Alex')).toBeInTheDocument()
  })

  it('keeps names and order without a caller', () => {
    render(<SettlementView settlement={settlement} memberNames={names} monthName="december" />)
    expect(cardLabels()).toEqual(['Alex', 'Mira', 'Kim'])
    expect(screen.getByText('Mira → Alex')).toBeInTheDocument()
  })

  it('shows amounts in the household currency (EUR shows € and no kr)', () => {
    render(<SettlementView settlement={settlement} memberNames={names} monthName="december" />, {
      ...household,
      currency: 'EUR',
    })
    expect(screen.getAllByText(/€/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/kr/)).toBeNull()
  })
})
