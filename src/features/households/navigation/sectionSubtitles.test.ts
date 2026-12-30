import { describe, expect, it } from 'vitest'
import type { PantryItemResponse, ScheduleOccurrenceResponse } from '@/shared/api/types'
import { ids, pantryMilk, pantryPeas, pantryYogurt } from '@/test/msw/fixtures'
import {
  alertCountLabel,
  economySubtitle,
  grocerySubtitle,
  missingMonthSubtitle,
  pantrySubtitle,
  scheduleSubtitle,
} from './sectionSubtitles'

const names: Record<string, string> = { [ids.erik]: 'Erik', [ids.anna]: 'Anna', [ids.liv]: 'Liv' }
const nameOf = (id: string) => names[id] ?? 'Okänd'
const money = (amount: number) => `${amount} kr`

describe('economySubtitle', () => {
  const transfer = (fromMemberId: string, toMemberId: string, amount = 1240) => ({
    fromMemberId,
    toMemberId,
    amount,
  })

  it('names who sends the caller money', () => {
    expect(economySubtitle([transfer(ids.anna, ids.erik)], ids.erik, nameOf, money)).toBe(
      'Anna skickar dig 1240 kr',
    )
  })

  it('names who the caller sends money to', () => {
    expect(economySubtitle([transfer(ids.erik, ids.anna, 500)], ids.erik, nameOf, money)).toBe(
      'Du skickar 500 kr till Anna',
    )
  })

  it('says everyone is even without transfers', () => {
    expect(economySubtitle([], ids.erik, nameOf, money)).toBe('Alla är jämnt')
  })

  it('says so when no transfer involves the caller', () => {
    expect(economySubtitle([transfer(ids.anna, ids.liv)], ids.erik, nameOf, money)).toBe(
      'Ingen överföring för dig',
    )
  })

  it('capitalises the month that is not created', () => {
    expect(missingMonthSubtitle('december')).toBe('December är inte skapad än')
  })
})

describe('scheduleSubtitle', () => {
  const occurrence = (
    title: string,
    start: string,
    end: string,
    isAllDay = false,
  ): ScheduleOccurrenceResponse => ({
    scheduleEventId: title,
    title,
    memberId: null,
    isAllDay,
    start,
    end,
    isRecurring: false,
  })
  const now = new Date('2026-12-09T10:30:00')
  const dentist = occurrence('Tandläkare', '2026-12-09T09:00:00', '2026-12-09T10:00:00')
  const lunch = occurrence('Lunch', '2026-12-09T12:00:00', '2026-12-09T13:00:00')
  const birthday = occurrence('Födelsedag', '2026-12-09T00:00:00', '2026-12-10T00:00:00', true)

  it('shows the first occurrence today that has not ended, with its start time', () => {
    expect(scheduleSubtitle([dentist, lunch], now)).toBe('Lunch kl 12:00')
  })

  it('keeps an occurrence that is under way', () => {
    expect(scheduleSubtitle([dentist], new Date('2026-12-09T09:30:00'))).toBe('Tandläkare kl 09:00')
  })

  it('writes idag for an all-day occurrence', () => {
    expect(scheduleSubtitle([lunch, birthday], now)).toBe('Födelsedag idag')
  })

  it('ignores other days', () => {
    const tomorrow = occurrence('Imorgon', '2026-12-10T09:00:00', '2026-12-10T10:00:00')
    expect(scheduleSubtitle([tomorrow], now)).toBe('Inget mer idag')
  })

  it('says there is nothing more when all have ended or there are none', () => {
    expect(scheduleSubtitle([dentist], now)).toBe('Inget mer idag')
    expect(scheduleSubtitle([], now)).toBe('Inget mer idag')
  })
})

describe('grocerySubtitle', () => {
  it('counts what is left', () => {
    expect(grocerySubtitle(5)).toBe('5 kvar')
  })

  it('names the shopper', () => {
    expect(grocerySubtitle(5, 'Anna')).toBe('5 kvar · Anna handlar')
    expect(grocerySubtitle(0, 'Du')).toBe('0 kvar · Du handlar')
  })
})

describe('pantrySubtitle', () => {
  const expiring = (name: string, daysUntilExpiry: number): PantryItemResponse => ({
    ...pantryMilk,
    name,
    daysUntilExpiry,
  })

  it('says when the first item expires today, tomorrow or in N days', () => {
    expect(pantrySubtitle([expiring('Mjölk', 0)])).toBe('Mjölk går ut idag')
    expect(pantrySubtitle([expiring('Mjölk', 1)])).toBe('Mjölk går ut imorgon')
    expect(pantrySubtitle([expiring('Mjölk', 2)])).toBe('Mjölk går ut om 2 dagar')
  })

  it('says when the item has expired', () => {
    expect(pantrySubtitle([pantryYogurt])).toBe('Yoghurt har gått ut')
  })

  it('says when an item is only running low', () => {
    expect(pantrySubtitle([pantryPeas])).toBe('Ärtor håller på att ta slut')
  })

  it('takes the first row: the soonest expiring item before low stock', () => {
    expect(pantrySubtitle([pantryPeas, pantryMilk, pantryYogurt])).toBe('Yoghurt har gått ut')
  })

  it('says nothing needs doing without items', () => {
    expect(pantrySubtitle([])).toBe('Inget behöver åtgärdas')
  })
})

describe('alertCountLabel', () => {
  it('uses the singular for one', () => {
    expect(alertCountLabel(1)).toBe('1 varning')
    expect(alertCountLabel(3)).toBe('3 varningar')
  })
})
