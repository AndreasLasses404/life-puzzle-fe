import { useState } from 'react'
import { matchPath, NavLink, useLocation } from 'react-router-dom'
import { House, LayoutGrid, Settings } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { paths } from '@/shared/routes/paths'
import { FeaturesSheet } from './FeaturesSheet'
import { householdSections } from './sections'

const itemClass =
  'flex min-w-22 flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-muted-foreground aria-[current=page]:font-bold aria-[current=page]:text-primary'

/**
 * The phone navigation: Hem, the features button, Inställningar. Fixed to the bottom of the phone column.
 * The open sheet's overlay covers the bar, so a tap outside the sheet closes it.
 */
export function BottomNav({ householdId }: { householdId: string }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const current = householdSections.find(
    (s) => matchPath({ path: s.to(householdId), end: false }, pathname) !== null,
  )

  return (
    <>
      <FeaturesSheet householdId={householdId} open={open} onOpenChange={setOpen} />
      <nav
        aria-label="Huvudmeny"
        className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-(--bottom-nav-h) max-w-md items-start justify-around border-t bg-card px-2 pt-1.5 pb-[env(safe-area-inset-bottom)]"
      >
        <NavLink to={paths.household(householdId)} end className={itemClass}>
          <House aria-hidden className="size-6" />
          Hem
        </NavLink>
        <button
          type="button"
          aria-label="Funktioner"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={cn(itemClass, current && 'font-bold text-primary')}
        >
          <span className="-mt-6.5 flex size-13 items-center justify-center rounded-full border-4 border-card bg-primary text-primary-foreground shadow-lg">
            <LayoutGrid aria-hidden className="size-[22px]" />
          </span>
          {current && <span aria-hidden>{current.label}</span>}
        </button>
        <NavLink to={paths.settings(householdId)} className={itemClass}>
          <Settings aria-hidden className="size-6" />
          Inställningar
        </NavLink>
      </nav>
    </>
  )
}
