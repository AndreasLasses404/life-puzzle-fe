import { useState } from 'react'
import { NameSheet } from '@/features/households/components/NameSheet'
import type { MemberResponse } from '@/shared/api/types'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { useCreateMember } from '../api/useMemberMutations'
import { MemberRow } from './MemberRow'

interface Props {
  householdId: string
  members: MemberResponse[] | undefined
  error?: unknown
  onRetry?: () => void
  canManage: boolean
  onInvite: (memberId: string) => void
}

export function MembersSection({
  householdId,
  members,
  error,
  onRetry,
  canManage,
  onInvite,
}: Props) {
  const [adding, setAdding] = useState(false)
  const create = useCreateMember(householdId)
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-card px-[18px] py-4">
      <h2 className="text-base font-bold">Medlemmar</h2>
      {members ? (
        <ul aria-label="Medlemmar" className="divide-y divide-secondary">
          {members.map((m) => (
            <MemberRow
              key={m.id}
              householdId={householdId}
              member={m}
              canManage={canManage}
              onInvite={onInvite}
            />
          ))}
        </ul>
      ) : error ? (
        <ErrorRetry error={error} onRetry={() => onRetry?.()} />
      ) : (
        <Skeleton className="h-16 w-full" />
      )}
      {canManage && (
        <>
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => setAdding(true)}
          >
            Lägg till medlem
          </Button>
          <NameSheet
            open={adding}
            onOpenChange={setAdding}
            title="Lägg till medlem"
            onSave={create.mutateAsync}
          />
        </>
      )}
    </section>
  )
}
