import { describe, expect, it } from 'vitest'
import { ApiError } from '@/shared/api/apiError'
import { errorMessage, errorMessagesByCode } from './errorMessages'

describe('errorMessage', () => {
  it('returns Swedish text for Member.InUse', () => {
    const error = new ApiError({ status: 409, errorCode: 'Member.InUse' })
    expect(errorMessage(error)).toBe('Medlemmen finns med i en månad och kan inte tas bort.')
  })

  it('returns the required texts for other spec-mandated codes', () => {
    expect(
      errorMessage(new ApiError({ status: 409, errorCode: 'Month.ParticipantHasEntries' })),
    ).toBe('Någon du tog bort har inkomster eller utgifter den här månaden.')
    expect(
      errorMessage(new ApiError({ status: 403, errorCode: 'Household.CreationNotAllowed' })),
    ).toBe('Du har inte blivit inbjuden till något hushåll än.')
  })

  it('returns Swedish text for Member.IsOwner', () => {
    expect(errorMessage(new ApiError({ status: 409, errorCode: 'Member.IsOwner' }))).toBe(
      'Det går inte att göra så med hushållets ägare (ägaren kan inte tas bort eller markeras som barn).',
    )
  })

  it('returns Swedish text for Month.Settled', () => {
    expect(errorMessage(new ApiError({ status: 409, errorCode: 'Month.Settled' }))).toBe(
      'Månaden är avräknad och kan inte ändras. Öppna den igen för att ändra.',
    )
  })

  it('returns Swedish texts for the pantry codes', () => {
    expect(errorMessage(new ApiError({ status: 404, errorCode: 'PantryItem.NotFound' }))).toBe(
      'Varan hittades inte.',
    )
    expect(
      errorMessage(new ApiError({ status: 400, errorCode: 'PantryItem.UnknownStoragePlace' })),
    ).toBe('Okänd förvaringsplats. Välj kyl, frys eller skåp.')
    expect(
      errorMessage(new ApiError({ status: 409, errorCode: 'PantryItem.ChangedConcurrently' })),
    ).toBe('Någon annan ändrade varan samtidigt. Försök igen.')
  })

  it('uses status fallbacks for unknown codes', () => {
    expect(errorMessage(new ApiError({ status: 404, errorCode: 'X.Y' }))).toBe('Hittades inte.')
    expect(errorMessage(new ApiError({ status: 403 }))).toBe('Du har inte behörighet.')
    expect(errorMessage(new ApiError({ status: 500, errorCode: 'Nope' }))).toBe(
      'Något gick fel. Försök igen.',
    )
  })

  it('returns the generic text for network errors and unknown values', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe('Något gick fel. Försök igen.')
    expect(errorMessage('x')).toBe('Något gick fel. Försök igen.')
  })

  it('has a non-empty message for every code in the table', () => {
    for (const [code, message] of Object.entries(errorMessagesByCode)) {
      expect(message.trim(), code).not.toBe('')
    }
  })
})
