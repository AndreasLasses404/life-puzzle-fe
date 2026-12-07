import type { TransferResponse } from '@/shared/api/types'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { nameOf } from '@/features/members/memberNames'
import { transferLabel } from '../transferLabel'

interface Props {
  transfers: TransferResponse[]
  memberNames: Map<string, string>
  onOpen: () => void
  /** The signed-in caller's member; their transfers read "X skickar dig" / "Du skickar till X". */
  myMemberId?: string
}

export function TransferStrip({ transfers, memberNames, onOpen, myMemberId }: Props) {
  const formatMoney = useFormatMoney()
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
            <span>{transferLabel(t, (id) => nameOf(memberNames, id), myMemberId)}</span>
            <span className="font-bold text-gold tabular-nums">{formatMoney(t.amount)}</span>
          </span>
        ))
      )}
    </button>
  )
}
