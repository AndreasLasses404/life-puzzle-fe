import { describe, expect, it } from 'vitest'
import { transferLabel } from './transferLabel'

const names: Record<string, string> = { a: 'Anna', e: 'Erik', k: 'Kalle' }
const name = (id: string) => names[id] ?? 'Okänd'

describe('transferLabel', () => {
  it('says "<name> skickar dig" for a transfer to the caller', () => {
    expect(transferLabel({ fromMemberId: 'a', toMemberId: 'e' }, name, 'e')).toBe(
      'Anna skickar dig',
    )
  })

  it('says "Du skickar till <name>" for a transfer from the caller', () => {
    expect(transferLabel({ fromMemberId: 'e', toMemberId: 'a' }, name, 'e')).toBe(
      'Du skickar till Anna',
    )
  })

  it('keeps the arrow for a transfer between two other members', () => {
    expect(transferLabel({ fromMemberId: 'a', toMemberId: 'k' }, name, 'e')).toBe('Anna → Kalle')
  })

  it('keeps the arrow without a caller', () => {
    expect(transferLabel({ fromMemberId: 'a', toMemberId: 'e' }, name)).toBe('Anna → Erik')
  })
})
