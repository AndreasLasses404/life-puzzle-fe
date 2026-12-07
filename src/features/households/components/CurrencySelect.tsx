import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { currencyOptions } from '../currencies'

interface Props {
  id: string
  value: string
  onValueChange: (currency: string) => void
  disabled?: boolean
  className?: string
}

/** 'Valuta' select with the supported currencies; an unknown current code is added as an extra option. */
export function CurrencySelect({ id, value, onValueChange, disabled, className }: Props) {
  return (
    <div className={className}>
      <Label htmlFor={id}>Valuta</Label>
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {currencyOptions(value).map((c) => (
            <SelectItem key={c.code} value={c.code}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
