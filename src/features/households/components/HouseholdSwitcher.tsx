import { Link, useNavigate } from 'react-router-dom'
import { paths } from '@/shared/routes/paths'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { useHouseholds } from '../api/useHouseholds'
import { useCurrentHousehold } from '../CurrentHouseholdContext'

export function HouseholdSwitcher() {
  const current = useCurrentHousehold()
  const { data: households = [] } = useHouseholds()
  const navigate = useNavigate()
  const canSwitch = households.length > 1

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="font-semibold">
          {current.name}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {canSwitch && (
          <>
            {households.map((h) => (
              <DropdownMenuItem
                key={h.id}
                aria-current={h.id === current.id ? 'true' : undefined}
                className="aria-[current=true]:font-semibold"
                onSelect={() => void navigate(paths.household(h.id))}
              >
                {h.name}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link to={paths.settings(current.id)}>Inställningar</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
