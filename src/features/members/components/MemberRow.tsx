import { useState } from 'react'
import type { MemberResponse } from '@/shared/api/types'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { Button } from '@/shared/ui/button'
import { useDeleteMember, useUnlinkMember, useUpdateMember } from '../api/useMemberMutations'
import { isChild, memberKindOf } from '../memberKind'
import { MemberSheet } from './MemberSheet'

interface Props {
  householdId: string
  member: MemberResponse
  /** Owner-only actions are rendered when true. */
  canManage: boolean
  onInvite: (memberId: string) => void
}

type Confirming = 'delete' | 'unlink' | null

export function MemberRow({ householdId, member, canManage, onInvite }: Props) {
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState<Confirming>(null)
  const update = useUpdateMember(householdId, member.id)
  const remove = useDeleteMember(householdId)
  const unlink = useUnlinkMember(householdId)
  const isOwner = member.role === 'Owner'

  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <span className="font-medium">{member.name}</span>
      {isOwner && <span className="bg-secondary rounded px-2 text-xs">ägare</span>}
      {isChild(member) && <span className="bg-secondary rounded px-2 text-xs">barn</span>}
      <span className="text-muted-foreground text-sm">
        {member.isLinked ? 'inloggad' : 'ej inloggad'}
      </span>
      {canManage && (
        <div className="ml-auto flex flex-wrap gap-1">
          {!member.isLinked && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Bjud in ${member.name}…`}
              onClick={() => onInvite(member.id)}
            >
              Bjud in…
            </Button>
          )}
          {member.isLinked && !isOwner && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Koppla bort ${member.name}`}
              onClick={() => setConfirming('unlink')}
            >
              Koppla bort
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Redigera ${member.name}`}
            onClick={() => setEditing(true)}
          >
            Redigera
          </Button>
          {!isOwner && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Ta bort ${member.name}`}
              onClick={() => setConfirming('delete')}
            >
              Ta bort
            </Button>
          )}
        </div>
      )}
      {canManage && (
        <>
          <MemberSheet
            open={editing}
            onOpenChange={setEditing}
            title={`Redigera ${member.name}`}
            initialName={member.name}
            initialKind={memberKindOf(member)}
            isOwner={isOwner}
            onSave={update.mutateAsync}
          />
          <AlertDialog
            open={confirming !== null}
            onOpenChange={(open) => !open && setConfirming(null)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {confirming === 'delete'
                    ? `Ta bort ${member.name}?`
                    : `Koppla bort ${member.name}?`}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirming === 'delete'
                    ? 'Medlemmen tas bort från hushållet.'
                    : 'Personen förlorar åtkomst till hushållet men medlemmen finns kvar.'}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Avbryt</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() =>
                    confirming === 'delete' ? remove.mutate(member.id) : unlink.mutate(member.id)
                  }
                >
                  {confirming === 'delete' ? 'Ta bort' : 'Koppla bort'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </li>
  )
}
