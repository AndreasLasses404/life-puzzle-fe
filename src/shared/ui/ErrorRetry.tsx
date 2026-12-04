import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from './button'

interface Props {
  error: unknown
  onRetry: () => void
}

export function ErrorRetry({ error, onRetry }: Props) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p role="alert">{errorMessage(error)}</p>
      <Button type="button" onClick={onRetry}>
        Försök igen
      </Button>
    </div>
  )
}
