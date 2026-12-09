import { describe, expect, it } from 'vitest'
import { childMember, ownerMember, partnerMember } from '@/test/msw/fixtures'
import { colorOf, householdColor, memberColorMap, memberPalette } from './memberColors'

describe('memberColorMap', () => {
  it('gives members palette colours by their order', () => {
    const colors = memberColorMap([ownerMember, partnerMember, childMember])
    expect(colors.get(ownerMember.id)).toBe(memberPalette[0])
    expect(colors.get(partnerMember.id)).toBe(memberPalette[1])
    expect(colors.get(childMember.id)).toBe(memberPalette[2])
  })

  it('is stable: the same members in the same order give the same colours', () => {
    const a = memberColorMap([ownerMember, partnerMember])
    const b = memberColorMap([ownerMember, partnerMember])
    expect(a.get(partnerMember.id)).toBe(b.get(partnerMember.id))
  })

  it('gives every member of a household a different colour up to the palette size', () => {
    const members = memberPalette.map((_, i) => ({ id: `m${i}` }))
    const classes = new Set([...memberColorMap(members).values()].map((c) => c.solid))
    expect(classes.size).toBe(memberPalette.length)
  })

  it('wraps around after the last colour', () => {
    const members = Array.from({ length: memberPalette.length + 1 }, (_, i) => ({ id: `m${i}` }))
    expect(memberColorMap(members).get(`m${memberPalette.length}`)).toBe(memberPalette[0])
  })
})

describe('colorOf', () => {
  const colors = memberColorMap([ownerMember])

  it('uses the member’s colour', () => {
    expect(colorOf(colors, ownerMember.id)).toBe(memberPalette[0])
  })

  it('uses the neutral colour for the whole household, and for unknown members', () => {
    expect(colorOf(colors, null)).toBe(householdColor)
    expect(colorOf(colors, undefined)).toBe(householdColor)
    expect(colorOf(colors, 'gone')).toBe(householdColor)
  })

  it('keeps the neutral colour out of the palette', () => {
    expect(memberPalette).not.toContain(householdColor)
    expect(memberPalette.map((c) => c.solid)).not.toContain(householdColor.solid)
  })
})
