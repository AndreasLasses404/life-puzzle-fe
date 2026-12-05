import type { SettlementResponse } from '@/shared/api/types'

/**
 * What every member keeps after the food share and the transfers. Settlement makes this equal for all
 * members up to cent rounding, so the mean is the exact figure. Null when the month has no members.
 */
export function equalLeftOver(settlement: SettlementResponse): number | null {
  const { members } = settlement
  if (members.length === 0) return null
  const sum = members.reduce((total, m) => total + m.leftOverAfterTransfers, 0)
  return Math.round((sum / members.length) * 100) / 100
}
