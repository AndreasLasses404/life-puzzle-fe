import type { TransferResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { UNKNOWN_MEMBER } from '../memberNames'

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
      className="flex w-full flex-col gap-1 rounded-md border bg-background px-3 py-2 text-left text-sm"
    >
      {transfers.length === 0 ? (
        <span>Alla är jämnt</span>
      ) : (
        transfers.map((t) => (
          <span key={`${t.fromMemberId}-${t.toMemberId}`} className="flex justify-between">
            <span>{`${memberNames.get(t.fromMemberId) ?? UNKNOWN_MEMBER} → ${memberNames.get(t.toMemberId) ?? UNKNOWN_MEMBER}`}</span>
            <span className="tabular-nums">{formatSek(t.amount)}</span>
          </span>
        ))
      )}
    </button>
  )
}
