import type { MemberResponse } from '@/shared/api/types'

export const UNKNOWN_MEMBER = 'Okänd'

export function memberNameMap(members: MemberResponse[]): Map<string, string> {
  return new Map(members.map((m) => [m.id, m.name]))
}
