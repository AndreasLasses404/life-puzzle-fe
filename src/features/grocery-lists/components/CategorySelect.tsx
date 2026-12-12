import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { NO_CATEGORY_LABEL, NO_CATEGORY_OPTION, categoryOption } from '../domain/groceryCategory'

interface Props {
  /** Id for the caller's <Label htmlFor>. */
  id: string
  /** The list's category names in their order. */
  categories: readonly string[]
  /** An option value (categoryOption / NO_CATEGORY_OPTION), or '' for no selection (placeholder). */
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  size?: 'sm' | 'default'
  className?: string
}

/** Category picker: "Ingen kategori" and then the list's own categories in order. */
export function CategorySelect({
  id,
  categories,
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
        <SelectItem value={NO_CATEGORY_OPTION}>{NO_CATEGORY_LABEL}</SelectItem>
        {categories.map((name) => (
          <SelectItem key={name} value={categoryOption(name)}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
