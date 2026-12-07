import { useMembers } from '@/features/members/api/useMembers'
import { useMyMember } from '@/features/members/api/useMyMember'
import { cn } from '@/shared/lib/cn'

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

const avatarTones = ['bg-primary', 'bg-destructive', 'bg-warn-foreground'] as const

/** Today's date, the household's name and its members' initials. */
export function HomeHeader({ householdId, name }: { householdId: string; name: string }) {
  const { data: members = [] } = useMembers(householdId)
  const me = useMyMember(householdId)
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted-foreground">
          {dateFormatter.format(new Date())}
        </p>
        <h1 className="mt-0.5 truncate text-[26px] font-extrabold tracking-tight">
          {me ? `Hej ${me.name}` : name}
        </h1>
        {me && <p className="truncate text-sm text-muted-foreground">{name}</p>}
      </div>
      <ul aria-label="Medlemmar" className="flex shrink-0">
        {members.map((m, i) => (
          <li
            key={m.id}
            title={m.name}
            className={cn(
              'flex size-[34px] items-center justify-center rounded-full border-2 border-background text-[13px] font-bold text-white not-first:-ml-2.5',
              avatarTones[i % avatarTones.length],
            )}
          >
            {m.name.charAt(0).toUpperCase()}
          </li>
        ))}
      </ul>
    </header>
  )
}
