import { useCallback } from 'react'
import { formatMoney } from '@/shared/domain/money'
import { useCurrentHousehold } from './CurrentHouseholdContext'

/** Formats amounts in the current household's currency. */
export function useFormatMoney(): (amount: number) => string {
  const { currency } = useCurrentHousehold()
  return useCallback((amount: number) => formatMoney(amount, currency), [currency])
}
