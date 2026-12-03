import type { MemberResponse } from '@/shared/api/types'
import type { AuthUser } from '@/shared/auth/AuthContext'

const storageKey = (householdId: string) => `lp.lastMember.${householdId}`

export function getLastChosenMember(householdId: string): string | null {
  return localStorage.getItem(storageKey(householdId))
}

export function setLastChosenMember(householdId: string, memberId: string): void {
  localStorage.setItem(storageKey(householdId), memberId)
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
