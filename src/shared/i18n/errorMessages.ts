import { ApiError } from '@/shared/api/apiError'

const GENERIC = 'Något gick fel. Försök igen.'

export const errorMessagesByCode: Record<string, string> = {
  'Entry.MemberNotParticipant': 'Medlemmen deltar inte i den här månaden.',
  'Entry.NotYourEntry': 'Du kan bara ändra dina egna poster och poster för medlemmar utan konto.',
  'Household.CreationNotAllowed': 'Du har inte blivit inbjuden till något hushåll än.',
  'Household.NotFound': 'Hushållet hittades inte.',
  'Household.OwnerRequired': 'Bara hushållets ägare kan göra det här.',
  'Invitation.AlreadyExists': 'Den här e-postadressen har redan en väntande inbjudan.',
  'Invitation.AlreadyMember': 'Den här personen är redan medlem i hushållet.',
  'Invitation.EmailNotVerified':
    'Din e-postadress måste vara verifierad för att använda inbjudningar.',
  'Invitation.InvalidMember': 'Den valda medlemmen kan inte kopplas till en inbjudan.',
  'Invitation.NotFound': 'Inbjudan hittades inte.',
  'Member.InUse': 'Medlemmen finns med i en månad och kan inte tas bort.',
  'Member.IsOwner':
    'Det går inte att göra så med hushållets ägare (ägaren kan inte tas bort eller markeras som barn).',
  'Member.NotFound': 'Medlemmen hittades inte.',
  'Member.NotLinked': 'Medlemmen är inte kopplad till något konto.',
  'Month.AlreadyExists': 'Det finns redan en månad för den perioden.',
  'Month.InvalidParticipants': 'Ogiltiga deltagare för månaden.',
  'Month.NotFound': 'Månaden hittades inte.',
  'Month.NoPreviousMonth': 'Det finns ingen tidigare månad att kopiera från.',
  'Month.ParticipantHasEntries': 'Någon du tog bort har inkomster eller utgifter den här månaden.',
  'Month.Settled': 'Månaden är avräknad och kan inte ändras. Öppna den igen för att ändra.',
  'Income.NotFound': 'Inkomsten hittades inte.',
  'Expense.NotFound': 'Utgiften hittades inte.',
  'GroceryList.NotFound': 'Listan hittades inte.',
  'GroceryItem.NotFound': 'Varan hittades inte.',
  'GroceryList.Full': 'Listan är full (max 500 varor).',
  'PantryItem.NotFound': 'Varan hittades inte.',
  'PantryItem.UnknownStoragePlace': 'Okänd förvaringsplats. Välj kyl, frys eller skåp.',
  'PantryItem.ChangedConcurrently': 'Någon annan ändrade varan samtidigt. Försök igen.',
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return GENERIC
  if (error.errorCode && Object.hasOwn(errorMessagesByCode, error.errorCode))
    return errorMessagesByCode[error.errorCode]
  if (error.status === 404) return 'Hittades inte.'
  if (error.status === 403) return 'Du har inte behörighet.'
  return GENERIC
}
