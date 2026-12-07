import type { MemberResponse } from '@/shared/api/types'

/** The member kinds the API accepts. */
export type MemberKind = 'Adult' | 'Child'

export const memberKinds: readonly MemberKind[] = ['Adult', 'Child']

export const memberKindLabels: Record<MemberKind, string> = {
  Adult: 'Vuxen',
  Child: 'Barn',
}

/** The generated type has `kind: string`; anything other than 'Child' counts as an adult. */
export function memberKindOf(member: Pick<MemberResponse, 'kind'>): MemberKind {
  return member.kind === 'Child' ? 'Child' : 'Adult'
}

export function isChild(member: Pick<MemberResponse, 'kind'>): boolean {
  return memberKindOf(member) === 'Child'
}
