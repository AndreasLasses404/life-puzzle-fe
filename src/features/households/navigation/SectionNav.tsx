import { NavLink, useMatch } from 'react-router-dom'
import { Settings } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { paths } from '@/shared/routes/paths'
import { householdSections, type HouseholdSection } from './sections'

const itemClass =
  'flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:font-medium'

/** Household navigation: sections, their sub-navigation, and settings. Used by the sidebar and the mobile drawer. */
export function SectionNav({
  householdId,
  className,
}: {
  householdId: string
  className?: string
}) {
  return (
    <nav aria-label="Hushåll" className={cn('flex flex-1 flex-col gap-1', className)}>
      <ul className="flex flex-col gap-1">
        {householdSections.map((section) => (
          <SectionItem key={section.label} householdId={householdId} section={section} />
        ))}
      </ul>
      <NavLink to={paths.settings(householdId)} className={cn(itemClass, 'mt-auto')}>
        <Settings aria-hidden className="size-4" />
        Inställningar
      </NavLink>
    </nav>
  )
}

function SectionItem({ householdId, section }: { householdId: string; section: HouseholdSection }) {
  const { label, icon: Icon, SubNav } = section
  const root = section.to(householdId)
  const active = useMatch({ path: root, end: false }) !== null
  return (
    <li>
      {/* aria-current="true", not "page": the section stays current on every page below it. */}
      <NavLink
        to={root}
        aria-current="true"
        className={cn(itemClass, 'aria-[current=true]:font-medium')}
      >
        <Icon aria-hidden className="size-4" />
        {label}
      </NavLink>
      {active && SubNav && (
        <div className="mt-1 ml-4 border-l pl-2">
          <SubNav householdId={householdId} />
        </div>
      )}
    </li>
  )
}
