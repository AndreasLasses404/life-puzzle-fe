import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TransferStrip } from './TransferStrip'

const names = new Map([
  ['a', 'Alex'],
  ['m', 'Mira'],
  ['k', 'Kim'],
])
const transfers = [{ fromMemberId: 'm', toMemberId: 'a', amount: 3485 }]

describe('TransferStrip', () => {
  it('shows "Alla är jämnt" with no transfers', () => {
    render(<TransferStrip transfers={[]} memberNames={new Map()} onOpen={() => undefined} />)
    expect(screen.getByText('Alla är jämnt')).toBeInTheDocument()
  })

  it('keeps the arrow without a caller', () => {
    render(<TransferStrip transfers={transfers} memberNames={names} onOpen={() => undefined} />)
    expect(screen.getByText('Mira → Alex')).toBeInTheDocument()
  })

  it('says "<name> skickar dig" for a transfer to the caller', () => {
    render(
      <TransferStrip
        transfers={transfers}
        memberNames={names}
        onOpen={() => undefined}
        myMemberId="a"
      />,
    )
    expect(screen.getByText('Mira skickar dig')).toBeInTheDocument()
  })

  it('says "Du skickar till <name>" for a transfer from the caller', () => {
    render(
      <TransferStrip
        transfers={transfers}
        memberNames={names}
        onOpen={() => undefined}
        myMemberId="m"
      />,
    )
    expect(screen.getByText('Du skickar till Alex')).toBeInTheDocument()
  })

  it('keeps the arrow for a transfer between two other members', () => {
    render(
      <TransferStrip
        transfers={transfers}
        memberNames={names}
        onOpen={() => undefined}
        myMemberId="k"
      />,
    )
    expect(screen.getByText('Mira → Alex')).toBeInTheDocument()
  })
})
