import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { GROCERY_CATEGORIES, NO_CATEGORY, NO_CATEGORY_LABEL } from '../domain/groceryCategory'

interface Props {
  /** Id for the caller's <Label htmlFor>. */
  id: string
  /** A category, NO_CATEGORY, or '' for no selection (shows the placeholder). */
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  size?: 'sm' | 'default'
  className?: string
}

/** Aisle picker: the known categories in store order plus "Ingen kategori". */
export function CategorySelect({
  id,
  value,
  onValueChange,
  placeholder,
  size = 'default',
  className,
}: Props) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger id={id} size={size} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_CATEGORY}>{NO_CATEGORY_LABEL}</SelectItem>
        {GROCERY_CATEGORIES.map((c) => (
          <SelectItem key={c.value} value={c.value}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
