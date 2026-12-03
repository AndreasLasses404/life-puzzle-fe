import type { MemberResponse } from '@/shared/api/types'
import { Checkbox } from '@/shared/ui/checkbox'
import { Label } from '@/shared/ui/label'

interface Props {
  members: MemberResponse[]
  value: string[]
  onToggle: (id: string, checked: boolean) => void
  error?: string
  idPrefix: string
}

export function ParticipantsFieldset({ members, value, onToggle, error, idPrefix }: Props) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">Deltagare</legend>
      {members.map((m) => (
        <div key={m.id} className="flex items-center gap-2">
          <Checkbox
            id={`${idPrefix}-${m.id}`}
            checked={value.includes(m.id)}
            onCheckedChange={(checked) => onToggle(m.id, checked === true)}
          />
          <Label htmlFor={`${idPrefix}-${m.id}`}>{m.name}</Label>
        </div>
      ))}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </fieldset>
  )
}
