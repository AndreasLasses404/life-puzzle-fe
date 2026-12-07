import { describe, expect, it } from 'vitest'
import { ids, ownerMember, partnerMember } from '@/test/msw/fixtures'
import { canWriteEntry } from './entryWriteAccess'

const liv = { ...partnerMember, id: ids.liv, name: 'Liv', isLinked: false }

describe('canWriteEntry', () => {
  it('allows your own member, as owner and as member', () => {
    expect(canWriteEntry(ids.erik, 'Owner', ownerMember)).toBe(true)
    expect(canWriteEntry(ids.anna, 'Member', partnerMember)).toBe(true)
  })

  it('lets the owner write for an unlinked member', () => {
    expect(canWriteEntry(ids.erik, 'Owner', liv)).toBe(true)
  })

  it('does not let the owner write for another linked member', () => {
    expect(canWriteEntry(ids.erik, 'Owner', partnerMember)).toBe(false)
  })

  it('does not let a non-owner write for an unlinked member', () => {
    expect(canWriteEntry(ids.anna, 'Member', liv)).toBe(false)
  })

  it('does not let a non-owner write for another linked member', () => {
    expect(canWriteEntry(ids.anna, 'Member', ownerMember)).toBe(false)
  })

  it('denies when the member is unknown', () => {
    expect(canWriteEntry(ids.erik, 'Owner', undefined)).toBe(false)
  })
})
