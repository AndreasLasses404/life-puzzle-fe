import type { MemberResponse } from '@/shared/api/types'

/** Tailwind classes of one colour. Written out in full so Tailwind sees them; tokens live in `index.css`. */
export interface MemberColor {
  /** Solid fill: the small dot and the selected chip. */
  solid: string
  /** Left edge of an occurrence card. */
  edge: string
}

/** Fixed palette; members take colours in `useMembers` order and wrap around after the last. */
export const memberPalette: readonly MemberColor[] = [
  { solid: 'bg-member-1', edge: 'border-member-1' },
  { solid: 'bg-member-2', edge: 'border-member-2' },
  { solid: 'bg-member-3', edge: 'border-member-3' },
  { solid: 'bg-member-4', edge: 'border-member-4' },
  { solid: 'bg-member-5', edge: 'border-member-5' },
  { solid: 'bg-member-6', edge: 'border-member-6' },
]

/** Neutral colour of household-wide events (`memberId` null). */
export const householdColor: MemberColor = {
  solid: 'bg-member-household',
  edge: 'border-member-household',
}

export type MemberColors = ReadonlyMap<string, MemberColor>

/** The same member always gets the same colour: the palette entry at their position in `members`. */
export function memberColorMap(members: readonly Pick<MemberResponse, 'id'>[]): MemberColors {
  return new Map(members.map((m, i) => [m.id, memberPalette[i % memberPalette.length]]))
}

/** Colour of an occurrence's member; household-wide (and unknown) members use the neutral colour. */
export function colorOf(colors: MemberColors, memberId: string | null | undefined): MemberColor {
  return (memberId ? colors.get(memberId) : undefined) ?? householdColor
}
