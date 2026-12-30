import { getDefaultNormalizer, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { CurrentHouseholdContext } from '@/features/households/CurrentHouseholdContext'
import type { SettlementResponse } from '@/shared/api/types'
import { formatMoney } from '@/shared/domain/money'
import { household } from '@/test/msw/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { SettlementSummaryCard } from './SettlementSummaryCard'

/** formatMoney uses non-breaking spaces; keep them when matching. */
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

function render(ui: ReactElement, currentHousehold = household) {
  return renderWithProviders(
    <CurrentHouseholdContext.Provider value={currentHousehold}>
      {ui}
    </CurrentHouseholdContext.Provider>,
  )
}

describe('SettlementSummaryCard', () => {
  it('shows what everyone keeps, the transfers and the food share', () => {
    render(
      <SettlementSummaryCard settlement={settlement} memberNames={names} monthName="december" />,
    )
    expect(screen.getByText('Alla behåller i december')).toBeInTheDocument()
    expect(screen.getByText(formatMoney(13760, 'SEK'), keepSpaces)).toBeInTheDocument()
    const row = (label: string) => screen.getByText(label).closest('li') as HTMLElement
    expect(
      within(row('Mira → Alex')).getByText(formatMoney(3485, 'SEK'), keepSpaces),
    ).toBeInTheDocument()
    expect(
      within(row('Alla skickar till matkontot')).getByText(formatMoney(3000, 'SEK'), keepSpaces),
    ).toBeInTheDocument()
  })

  it('formats every amount in the household currency (EUR shows € and no kr)', () => {
    render(
      <SettlementSummaryCard settlement={settlement} memberNames={names} monthName="december" />,
      { ...household, currency: 'EUR' },
    )
    expect(screen.getByText(formatMoney(13760, 'EUR'), keepSpaces)).toBeInTheDocument()
    const row = (label: string) => screen.getByText(label).closest('li') as HTMLElement
    expect(within(row('Mira → Alex')).getByText(/€/)).toBeInTheDocument()
    expect(within(row('Alla skickar till matkontot')).getByText(/€/)).toBeInTheDocument()
    expect(screen.queryByText(/kr/)).toBeNull()
  })

  it('says "<name> skickar dig" for a transfer to the caller', () => {
    render(
      <SettlementSummaryCard
        settlement={settlement}
        memberNames={names}
        monthName="december"
        myMemberId="a"
      />,
    )
    const li = screen.getByText('Mira skickar dig').closest('li') as HTMLElement
    expect(within(li).getByText(formatMoney(3485, 'SEK'), keepSpaces)).toBeInTheDocument()
    expect(screen.queryByText(/→/)).toBeNull()
  })

  it('says "Du skickar till <name>" for a transfer from the caller', () => {
    render(
      <SettlementSummaryCard
        settlement={settlement}
        memberNames={names}
        monthName="december"
        myMemberId="m"
      />,
    )
    const li = screen.getByText('Du skickar till Alex').closest('li') as HTMLElement
    expect(within(li).getByText(formatMoney(3485, 'SEK'), keepSpaces)).toBeInTheDocument()
  })

  it('keeps the arrow for a transfer between two other members', () => {
    render(
      <SettlementSummaryCard
        settlement={settlement}
        memberNames={names}
        monthName="december"
        myMemberId="z"
      />,
    )
    expect(screen.getByText('Mira → Alex')).toBeInTheDocument()
  })

  it('shows the status pill only when given a statusLabel', () => {
    const { rerender } = render(
      <SettlementSummaryCard settlement={settlement} memberNames={names} monthName="december" />,
    )
    expect(screen.queryByText('Öppen')).not.toBeInTheDocument()
    rerender(
      <CurrentHouseholdContext.Provider value={household}>
        <SettlementSummaryCard
          settlement={settlement}
          memberNames={names}
          monthName="december"
          statusLabel="Öppen"
        />
      </CurrentHouseholdContext.Provider>,
    )
    expect(screen.getByText('Öppen')).toBeInTheDocument()
  })

  it('says when nobody needs to send anything', () => {
    render(
      <SettlementSummaryCard
        settlement={{ ...settlement, transfers: [] }}
        memberNames={names}
        monthName="december"
      />,
    )
    expect(screen.getByText('Redan jämnt, ingen överföring mellan er')).toBeInTheDocument()
    expect(screen.queryByText(/→/)).toBeNull()
  })

  it('is a link when given a target', () => {
    render(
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
