import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TransferStrip } from './TransferStrip'

describe('TransferStrip', () => {
  it('shows "Alla är jämnt" with no transfers', () => {
    render(<TransferStrip transfers={[]} memberNames={new Map()} onOpen={() => undefined} />)
    expect(screen.getByText('Alla är jämnt')).toBeInTheDocument()
  })
})
