import { useSearchParams } from 'react-router-dom'
import { History } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { ALL_MONTHS_PARAM, ALL_MONTHS_VALUE } from '../allMonthsView'

/** Pill button that switches the month page to the list of all months (`?vy=alla`) and back. */
export function AllMonthsToggle() {
  const [params, setParams] = useSearchParams()
  const pressed = params.get(ALL_MONTHS_PARAM) === ALL_MONTHS_VALUE
  const toggle = () => {
    const next = new URLSearchParams(params)
    if (pressed) next.delete(ALL_MONTHS_PARAM)
    else next.set(ALL_MONTHS_PARAM, ALL_MONTHS_VALUE)
    setParams(next)
  }
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={toggle}
      className={cn(
        'flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
        pressed ? 'bg-primary text-primary-foreground' : 'bg-card hover:bg-accent',
      )}
    >
      <History aria-hidden className="size-4" />
      Alla månader
    </button>
  )
}
