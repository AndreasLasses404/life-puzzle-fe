import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import type { MemberResponse } from '@/shared/api/types'
import { useMembers } from './useMembers'

/** The signed-in caller's member, or undefined while members load or if it is not in the list. */
export function useMyMember(householdId: string): MemberResponse | undefined {
  const { memberId } = useCurrentHousehold()
  const { data } = useMembers(householdId)
  return data?.find((m) => m.id === memberId)
}
