import { useNavigate } from 'react-router-dom'
import { paths } from '@/shared/routes/paths'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { useHouseholds } from '../api/useHouseholds'
import { useCurrentHousehold } from '../CurrentHouseholdContext'

/** The open household's name; a menu to switch when the user is in more than one. */
export function HouseholdSwitcher() {
  const current = useCurrentHousehold()
  const { data: households = [] } = useHouseholds()
  const navigate = useNavigate()

  if (households.length <= 1) return <span className="font-semibold">{current.name}</span>

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="font-semibold">
          {current.name}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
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
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
