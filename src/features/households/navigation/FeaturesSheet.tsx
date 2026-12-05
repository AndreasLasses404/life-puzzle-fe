import type { MouseEvent } from 'react'
import { NavLink } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/shared/ui/drawer'
import { comingSoonSections, householdSections, type TileTone } from './sections'

const toneClass: Record<TileTone, string> = {
  navy: 'bg-hero text-gold',
  blue: 'bg-secondary text-primary',
  gold: 'bg-warn text-warn-foreground',
  rose: 'bg-danger-soft text-destructive',
}

const groupHeading = 'text-xs font-bold tracking-wider text-muted-foreground uppercase'

interface Props {
  householdId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The household's features, opened from the bottom bar's centre button. */
export function FeaturesSheet({ householdId, open, onOpenChange }: Props) {
  // Close on any link click, including the link to the page already shown.
  function closeOnLinkClick(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('a')) onOpenChange(false)
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent aria-describedby={undefined} className="mx-auto max-w-md rounded-t-[28px]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-[26px] font-extrabold tracking-tight">
            Funktioner
          </DrawerTitle>
        </DrawerHeader>
        <div
          className="flex flex-col gap-3 overflow-y-auto px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          onClick={closeOnLinkClick}
        >
          <h3 className={groupHeading}>Ditt hushåll</h3>
          <ul className="flex flex-col gap-3">
            {householdSections.map(({ label, icon: Icon, to, subtitle, tone }) => (
              <li key={label}>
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
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="text-base font-extrabold">{label}</span>
                    <span className="text-sm text-muted-foreground">{subtitle}</span>
                  </span>
                  <span className="hidden text-xs font-bold text-primary group-aria-[current=page]:inline">
                    Öppen nu
                  </span>
                  <ChevronRight aria-hidden className="size-[18px] text-muted-foreground" />
                </NavLink>
              </li>
            ))}
          </ul>
          <h3 className={cn(groupHeading, 'mt-1.5')}>Kommer snart</h3>
          <ul className="grid grid-cols-2 gap-2.5">
            {comingSoonSections.map(({ label, icon: Icon }) => (
              <li
                key={label}
                className="flex flex-col items-center gap-2 rounded-[18px] border-[1.5px] border-dashed border-border px-2 py-3.5 text-muted-foreground"
              >
                <Icon aria-hidden className="size-6" />
                <span className="text-sm font-bold">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
