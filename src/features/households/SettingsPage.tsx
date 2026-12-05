import { useState } from 'react'
import { InvitationsSection } from '@/features/invitations/components/InvitationsSection'
import { useMembers } from '@/features/members/api/useMembers'
import { MembersSection } from '@/features/members/components/MembersSection'
import { Button } from '@/shared/ui/button'
import { useRenameHousehold } from './api/useHouseholdMutations'
import { AccountCard } from './components/AccountCard'
import { DeleteHouseholdDialog } from './components/DeleteHouseholdDialog'
import { NameSheet } from './components/NameSheet'
import { useCurrentHousehold } from './CurrentHouseholdContext'

export function SettingsPage() {
  const household = useCurrentHousehold()
  const isOwner = household.role === 'Owner'
  const { data: members, error: membersError, refetch: refetchMembers } = useMembers(household.id)
  const rename = useRenameHousehold(household.id)
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteMemberId, setInviteMemberId] = useState<string | null>(null)

  function openInvite(memberId: string | null) {
    setInviteMemberId(memberId)
    setInviteOpen(true)
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[26px] font-extrabold tracking-tight">Inställningar</h1>
      <AccountCard />
      <section className="flex items-center justify-between gap-2 rounded-[20px] bg-card px-[18px] py-4">
        <h2 className="text-base font-bold">{household.name}</h2>
        {isOwner && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Byt namn på hushållet"
            onClick={() => setRenaming(true)}
          >
            Byt namn
          </Button>
        )}
      </section>
      <MembersSection
        householdId={household.id}
        members={members}
        error={membersError}
        onRetry={() => void refetchMembers()}
        canManage={isOwner}
        onInvite={openInvite}
      />
      {isOwner && (
        <>
          <InvitationsSection
            householdId={household.id}
            unlinkedMembers={(members ?? []).filter((m) => !m.isLinked)}
            inviteMemberId={inviteMemberId}
            inviteOpen={inviteOpen}
            onInviteOpenChange={setInviteOpen}
            onInviteNew={() => openInvite(null)}
          />
          <section className="flex flex-col gap-3 rounded-[20px] bg-card px-[18px] py-4">
            <h2 className="text-base font-bold text-destructive">Farozon</h2>
            <Button
              type="button"
              variant="destructive"
              className="self-start"
              onClick={() => setDeleting(true)}
            >
              Ta bort hushåll
            </Button>
          </section>
          <NameSheet
            open={renaming}
            onOpenChange={setRenaming}
            title="Byt namn på hushållet"
            initialName={household.name}
            onSave={rename.mutateAsync}
          />
          <DeleteHouseholdDialog
            householdId={household.id}
            householdName={household.name}
            open={deleting}
            onOpenChange={setDeleting}
          />
        </>
      )}
    </div>
  )
}
