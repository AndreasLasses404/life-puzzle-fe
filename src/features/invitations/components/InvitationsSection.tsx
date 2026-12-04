import type { MemberResponse } from '@/shared/api/types'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { useInvitations } from '../api/useInvitations'
import { useRevokeInvitation } from '../api/useInvitationMutations'
import { InviteForm } from './InviteForm'

interface Props {
  householdId: string
  unlinkedMembers: MemberResponse[]
  /** Set when "Bjud in…" on a member row asked to open the form with that member chosen. */
  inviteMemberId: string | null
  inviteOpen: boolean
  onInviteOpenChange: (open: boolean) => void
  onInviteNew: () => void
}

/** Owner-only: pending invitations plus the invite sheet. */
export function InvitationsSection({
  householdId,
  unlinkedMembers,
  inviteMemberId,
  inviteOpen,
  onInviteOpenChange,
  onInviteNew,
}: Props) {
  const { data: invitations, error, refetch } = useInvitations(householdId, { enabled: true })
  const revoke = useRevokeInvitation(householdId)

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Väntande inbjudningar</h2>
      {!invitations ? (
        error && <ErrorRetry error={error} onRetry={() => void refetch()} />
      ) : invitations.length === 0 ? (
        <p className="text-muted-foreground text-sm">Inga väntande inbjudningar</p>
      ) : (
        <ul className="divide-y">
          {invitations.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 py-2">
              <span>{i.email}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Återkalla inbjudan till ${i.email}`}
                onClick={() => revoke.mutate(i.id)}
              >
                Återkalla
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" className="self-start" onClick={onInviteNew}>
        Bjud in med e-post
      </Button>
      <ResponsiveSheet
        open={inviteOpen}
        onOpenChange={onInviteOpenChange}
        title="Bjud in med e-post"
      >
        <InviteForm
          householdId={householdId}
          unlinkedMembers={unlinkedMembers}
          initialMemberId={inviteMemberId ?? undefined}
          onDone={() => onInviteOpenChange(false)}
        />
      </ResponsiveSheet>
    </section>
  )
}
