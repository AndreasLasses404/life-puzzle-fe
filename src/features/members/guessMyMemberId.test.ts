import { describe, expect, it } from 'vitest'
import { defaultUser } from '@/test/defaultUser'
import { ids, ownerMember, partnerMember } from '@/test/msw/fixtures'
import { guessMyMemberId } from './guessMyMemberId'

const members = [ownerMember, partnerMember]
const both = [ids.erik, ids.anna]

describe('guessMyMemberId', () => {
  it('returns the linked member whose name equals the display name, ignoring case and spaces', () => {
    expect(
      guessMyMemberId(members, both, { ...defaultUser, displayName: ' ERIK ' }, ids.anna),
    ).toBe(ids.erik)
  })

  it('falls back to the last chosen member when the match is not a participant', () => {
    expect(guessMyMemberId(members, [ids.anna], defaultUser, ids.anna)).toBe(ids.anna)
  })

  it('ignores a last chosen member who is not a participant', () => {
    expect(guessMyMemberId(members, [ids.anna], defaultUser, ids.erik)).toBeNull()
  })

  it('returns null with no name match and no last chosen member', () => {
    expect(
      guessMyMemberId(members, both, { ...defaultUser, displayName: 'Kalle' }, null),
    ).toBeNull()
  })

  it('does not match an unlinked member', () => {
    const unlinked = [{ ...ownerMember, isLinked: false }, partnerMember]
    expect(guessMyMemberId(unlinked, both, defaultUser, null)).toBeNull()
  })
})
