import type { PantryItemResponse } from '@/shared/api/types'
import { cn } from '@/shared/lib/cn'
import { isExpired } from '../domain/pantryCache'

const badge = 'rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap'

/** 'Snart utgånget' / 'Utgånget' and 'Lite kvar', as reported by the server. */
export function PantryBadges({
  item,
}: {
  item: Pick<PantryItemResponse, 'isExpiringSoon' | 'isLowStock' | 'daysUntilExpiry'>
}) {
  if (!item.isExpiringSoon && !item.isLowStock) return null
  return (
    <>
      {item.isExpiringSoon &&
        (isExpired(item) ? (
          <span className={cn(badge, 'bg-danger-soft text-destructive')}>Utgånget</span>
        ) : (
          <span className={cn(badge, 'bg-warn text-warn-foreground')}>Snart utgånget</span>
        ))}
      {item.isLowStock && <span className={cn(badge, 'bg-secondary text-primary')}>Lite kvar</span>}
    </>
  )
}
