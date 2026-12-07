import type { TransferResponse } from '@/shared/api/types'

/**
 * A transfer phrased from the caller's point of view: "Anna skickar dig" when it goes to them,
 * "Du skickar till Anna" when it comes from them, otherwise "Anna → Erik".
 * `name` resolves a member id to a display name.
 */
export function transferLabel(
  transfer: Pick<TransferResponse, 'fromMemberId' | 'toMemberId'>,
  name: (memberId: string) => string,
  myMemberId?: string,
): string {
  if (myMemberId !== undefined) {
    if (transfer.toMemberId === myMemberId) return `${name(transfer.fromMemberId)} skickar dig`
    if (transfer.fromMemberId === myMemberId) return `Du skickar till ${name(transfer.toMemberId)}`
  }
  return `${name(transfer.fromMemberId)} → ${name(transfer.toMemberId)}`
}
