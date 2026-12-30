import { useState, type MouseEvent } from 'react'
import { NavLink } from 'react-router-dom'
import { ChevronRight, Search } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/shared/ui/drawer'
import { alertCountLabel } from './sectionSubtitles'
import { comingSoonSections, householdSections, type TileTone } from './sections'
import { useSectionStatus } from './useSectionStatus'

const toneClass: Record<TileTone, string> = {
  navy: 'bg-hero text-gold',
  blue: 'bg-secondary text-primary',
  gold: 'bg-warn text-warn-foreground',
  rose: 'bg-danger-soft text-destructive',
}

const groupHeading = 'text-xs font-bold tracking-wider text-muted-foreground uppercase'

const searchLabel = 'Sök funktioner'

/** Case-insensitive substring match of `query` in any of `texts`. */
function matches(query: string, ...texts: string[]): boolean {
  const needle = query.trim().toLocaleLowerCase('sv-SE')
  return needle === '' || texts.some((t) => t.toLocaleLowerCase('sv-SE').includes(needle))
}

interface Props {
  householdId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The household's features, opened from the bottom bar's centre button. */
export function FeaturesSheet({ householdId, open, onOpenChange }: Props) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent aria-describedby={undefined} className="mx-auto max-w-md rounded-t-[28px]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-[26px] font-extrabold tracking-tight">
            Funktioner
          </DrawerTitle>
        </DrawerHeader>
        {/* The content unmounts when the sheet closes: the search starts empty and the status is fetched only while open. */}
        <FeaturesBody householdId={householdId} onClose={() => onOpenChange(false)} />
      </DrawerContent>
    </Drawer>
  )
}

function FeaturesBody({ householdId, onClose }: { householdId: string; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const { subtitles, pantryAlerts } = useSectionStatus(householdId)

  // Close on any link click, including the link to the page already shown.
  function closeOnLinkClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('a')) onClose()
  }

  const live = householdSections.filter((s) => matches(query, s.label, s.description))
  const soon = comingSoonSections.filter((s) => matches(query, s.label))

  return (
    <div
      className="flex flex-col gap-3 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
      onClick={closeOnLinkClick}
    >
      <label className="flex h-11 items-center gap-2.5 rounded-[14px] bg-secondary px-3.5 text-muted-foreground">
        <Search aria-hidden className="size-[18px] shrink-0" />
        <input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      {live.length > 0 && (
        <>
          <h3 className={groupHeading}>Ditt hushåll</h3>
          <ul className="flex flex-col gap-3">
            {live.map(({ key, label, icon: Icon, to, description, tone }) => (
              <li key={key}>
                <NavLink
                  to={to(householdId)}
                  className="group flex items-center gap-3.5 rounded-[20px] bg-card px-3.5 py-3 aria-[current=page]:ring-2 aria-[current=page]:ring-primary"
                >
                  <span
                    className={cn(
                      'flex size-12 shrink-0 items-center justify-center rounded-[15px]',
                      toneClass[tone],
                    )}
                  >
                    <Icon aria-hidden className="size-6" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-base font-extrabold">{label}</span>
                    <span className="truncate text-sm text-muted-foreground">
                      {subtitles[key] ?? description}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-xs font-bold text-primary group-aria-[current=page]:inline">
                    Öppen nu
                  </span>
                  {key === 'pantry' && pantryAlerts !== undefined && pantryAlerts > 0 && (
                    <span
                      role="img"
                      aria-label={alertCountLabel(pantryAlerts)}
                      className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-destructive px-1.5 text-xs font-bold text-white"
                    >
                      <span aria-hidden>{pantryAlerts}</span>
                    </span>
                  )}
                  <ChevronRight
                    aria-hidden
                    className="size-[18px] shrink-0 text-muted-foreground"
                  />
                </NavLink>
              </li>
            ))}
          </ul>
        </>
      )}
      {soon.length > 0 && (
        <>
          <h3 className={cn(groupHeading, live.length > 0 && 'mt-1.5')}>Kommer snart</h3>
          <ul className="grid grid-cols-2 gap-2.5">
            {soon.map(({ label, icon: Icon }) => (
              <li
                key={label}
                className="flex flex-col items-center gap-2 rounded-[18px] border-[1.5px] border-dashed border-border px-2 py-3.5 text-muted-foreground"
              >
                <Icon aria-hidden className="size-6" />
                <span className="text-sm font-bold">{label}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {live.length === 0 && soon.length === 0 && (
        <p role="status" className="py-6 text-center text-sm text-muted-foreground">
          Inga funktioner matchar
        </p>
      )}
    </div>
  )
}
