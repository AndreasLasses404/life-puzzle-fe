import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SettlementResponse } from '@/shared/api/types'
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

describe('SettlementView', () => {
  it('shows the caller\'s card first as "Dina pengar", others keep name and order', () => {
    renderWithProviders(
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
    renderWithProviders(
      <SettlementView settlement={settlement} memberNames={names} monthName="december" />,
    )
    expect(cardLabels()).toEqual(['Alex', 'Mira', 'Kim'])
    expect(screen.getByText('Mira → Alex')).toBeInTheDocument()
  })
})
