import type { TransferResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { nameOf } from '@/features/members/memberNames'

interface Props {
  transfers: TransferResponse[]
  memberNames: Map<string, string>
  onOpen: () => void
}

export function TransferStrip({ transfers, memberNames, onOpen }: Props) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-1 rounded-[14px] bg-hero px-3.5 py-2.5 text-left text-sm text-white"
    >
      {transfers.length === 0 ? (
        <span>Alla är jämnt</span>
      ) : (
        transfers.map((t) => (
          <span key={`${t.fromMemberId}-${t.toMemberId}`} className="flex justify-between">
            <span>{`${nameOf(memberNames, t.fromMemberId)} → ${nameOf(memberNames, t.toMemberId)}`}</span>
            <span className="font-bold text-gold tabular-nums">{formatSek(t.amount)}</span>
          </span>
        ))
      )}
    </button>
  )
}
