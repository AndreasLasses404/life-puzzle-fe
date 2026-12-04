import { errorMessage } from '@/shared/i18n/errorMessages'

export function FormError({ error }: { error: unknown }) {
  if (error === null || error === undefined) return null
  return (
    <p role="alert" className="text-destructive text-sm">
      {errorMessage(error)}
    </p>
  )
}
