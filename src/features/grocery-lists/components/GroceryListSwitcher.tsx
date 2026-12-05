import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import type { GroceryListResponse } from '@/shared/api/types'
import { paths } from '@/shared/routes/paths'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { useGroceryLists } from '../api/useGroceryLists'
import { newListSearch } from '../newListParam'

interface Props {
  householdId: string
  current: Pick<GroceryListResponse, 'id' | 'name'>
}

/** The list's name as the page heading, with a menu to switch to another list or start a new one. */
export function GroceryListSwitcher({ householdId, current }: Props) {
  const { data: lists = [] } = useGroceryLists(householdId)
  return (
    <div className="flex min-w-0 items-center gap-1">
      <h1 className="truncate text-[26px] font-extrabold tracking-tight">{current.name}</h1>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Byt lista, nu ${current.name}`}>
            <ChevronDown aria-hidden className="size-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {lists.map((list) => (
            <DropdownMenuItem key={list.id} asChild>
              <Link
                to={paths.groceryList(householdId, list.id)}
                aria-current={list.id === current.id ? 'true' : undefined}
                className="aria-[current=true]:font-bold"
              >
                {list.name}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to={{ search: newListSearch }}>+ Ny lista</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
