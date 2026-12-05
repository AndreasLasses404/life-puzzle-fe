import { getDefaultNormalizer, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SettlementResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SettlementSummaryCard } from './SettlementSummaryCard'

/** formatSek uses non-breaking spaces; keep them when matching. */
const keepSpaces = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) }

const member = (memberId: string, name: string) => ({
  memberId,
  name,
  totalIncome: 0,
  totalExpenses: 0,
  foodAccountTransfer: 3000,
  leftOver: 0,
  leftOverAfterTransfers: 13760,
})

const settlement: SettlementResponse = {
  foodSharePerMember: 3000,
  members: [member('a', 'Alex'), member('m', 'Mira')],
  transfers: [{ fromMemberId: 'm', toMemberId: 'a', amount: 3485 }],
}
const names = new Map([
  ['a', 'Alex'],
  ['m', 'Mira'],
])

describe('SettlementSummaryCard', () => {
  it('shows what everyone keeps, the transfers and the food share', () => {
    renderWithProviders(
      <SettlementSummaryCard settlement={settlement} memberNames={names} monthName="december" />,
    )
    expect(screen.getByText('Alla behåller i december')).toBeInTheDocument()
    expect(screen.getByText(formatSek(13760), keepSpaces)).toBeInTheDocument()
    const transfer = screen.getByRole('listitem', { name: 'Mira → Alex' })
    expect(within(transfer).getByText(formatSek(3485), keepSpaces)).toBeInTheDocument()
    const food = screen.getByRole('listitem', { name: 'Till matkontot per person' })
    expect(within(food).getByText(formatSek(3000), keepSpaces)).toBeInTheDocument()
  })

  it('says when nobody needs to send anything', () => {
    renderWithProviders(
      <SettlementSummaryCard
        settlement={{ ...settlement, transfers: [] }}
        memberNames={names}
        monthName="december"
      />,
    )
    expect(screen.getByText('Alla är jämnt')).toBeInTheDocument()
    expect(screen.queryByRole('listitem', { name: /→/ })).toBeNull()
  })

  it('is a link when given a target', () => {
    renderWithProviders(
      <SettlementSummaryCard
        settlement={settlement}
        memberNames={names}
        monthName="december"
        to="/hushall/h1/ekonomi/manad/2026-12"
      />,
    )
    expect(screen.getByRole('link', { name: /Alla behåller i december/ })).toHaveAttribute(
      'href',
      '/hushall/h1/ekonomi/manad/2026-12',
    )
  })
})
