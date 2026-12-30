import { useSearchParams } from 'react-router-dom'

export const ALL_MONTHS_PARAM = 'vy'
export const ALL_MONTHS_VALUE = 'alla'

/** True when the month page shows the list of all months (`?vy=alla`). */
export function useAllMonthsView(): boolean {
  const [params] = useSearchParams()
  return params.get(ALL_MONTHS_PARAM) === ALL_MONTHS_VALUE
}
