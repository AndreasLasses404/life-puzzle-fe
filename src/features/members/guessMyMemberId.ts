import type { MemberResponse } from '@/shared/api/types'
import type { AuthUser } from '@/shared/auth/AuthContext'
import { getItem, setItem } from '@/shared/lib/safeStorage'

const storageKey = (householdId: string) => `lp.lastMember.${householdId}`

export function getLastChosenMember(householdId: string): string | null {
  return getItem(storageKey(householdId))
}

export function setLastChosenMember(householdId: string, memberId: string): void {
  setItem(storageKey(householdId), memberId)
}

export function guessMyMemberId(
  members: MemberResponse[],
  participantIds: string[],
  user: AuthUser,
  lastChosen: string | null,
): string | null {
  const name = user.displayName?.trim().toLowerCase()
  const me = name
    ? members.find(
        (m) => m.isLinked && m.name.trim().toLowerCase() === name && participantIds.includes(m.id),
      )
    : undefined
  if (me) return me.id
  return lastChosen !== null && participantIds.includes(lastChosen) ? lastChosen : null
}
