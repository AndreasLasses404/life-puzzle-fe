import { Baby } from 'lucide-react'
import { isChild } from '@/features/members/memberKind'
import type { MemberResponse } from '@/shared/api/types'
import { cn } from '@/shared/lib/cn'
import { colorOf, type MemberColors } from '../domain/memberColors'

interface Props {
  members: readonly MemberResponse[]
  colors: MemberColors
  /** Selected member ids; empty means "Alla". */
  selected: readonly string[]
  onChange: (selected: string[]) => void
}

const chip =
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors'

/** 'Alla' plus one chip per member. Filtering happens on the client; no request is made. */
export function MemberFilterChips({ members, colors, selected, onChange }: Props) {
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])
  return (
    <div
      role="group"
      aria-label="Filtrera på medlem"
      className="-mx-5 flex gap-2 overflow-x-auto px-5"
    >
      <button
        type="button"
        aria-pressed={selected.length === 0}
        className={cn(
          chip,
          selected.length === 0
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card',
        )}
        onClick={() => onChange([])}
      >
        Alla
      </button>
      {members.map((m) => {
        const on = selected.includes(m.id)
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={on}
            className={cn(chip, on ? 'border-primary bg-secondary' : 'border-border bg-card')}
            onClick={() => toggle(m.id)}
          >
            <span
              aria-hidden
              className={cn('size-2.5 rounded-full', colorOf(colors, m.id).solid)}
            />
            {m.name}
            {isChild(m) && <Baby aria-label="Barn" className="size-3.5 text-muted-foreground" />}
          </button>
        )
      })}
    </div>
  )
}
