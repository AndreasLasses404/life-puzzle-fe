import type { MemberResponse } from '@/shared/api/types'

/**
 * Mirrors the backend's EntryWriteAccess rule: a member may write their own entries,
 * and the household owner may also write entries of unlinked members.
 */
export function canWriteEntry(
  callerMemberId: string,
  callerRole: string,
  entryMember: MemberResponse | undefined,
): boolean {
  if (!entryMember) return false
  if (entryMember.id === callerMemberId) return true
  return callerRole === 'Owner' && entryMember.isLinked === false
}
