import type { MemberResponse } from '@/shared/api/types'

export function memberNameMap(members: MemberResponse[]): Map<string, string> {
  return new Map(members.map((m) => [m.id, m.name]))
}

export function nameOf(names: Map<string, string>, id: string, fallback = 'Okänd'): string {
  return names.get(id) ?? fallback
}
