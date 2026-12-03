import { useAuth } from '@/shared/auth/useAuth'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

export function UserMenu() {
  const { user, signOut } = useAuth()
  const label = user?.displayName ?? user?.email ?? 'Konto'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost">{label}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void signOut()}>Logga ut</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
