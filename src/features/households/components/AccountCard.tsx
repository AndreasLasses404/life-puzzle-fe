import { useAuth } from '@/shared/auth/useAuth'
import { Button } from '@/shared/ui/button'
import { HouseholdSwitcher } from './HouseholdSwitcher'

/** Which household is open (and switching to another), who is signed in, and signing out. */
export function AccountCard() {
  const { user, signOut } = useAuth()
  const label = user?.displayName ?? user?.email ?? 'Konto'
  return (
    <section
      aria-label="Konto"
      className="flex flex-col gap-3 rounded-[20px] bg-card px-[18px] py-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">Hushåll</span>
        <HouseholdSwitcher />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold">{label}</span>
        <Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>
          Logga ut
        </Button>
      </div>
    </section>
  )
}
