import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useHouseholdRealtimeStatus } from '@/features/households/realtime/HouseholdRealtimeStatusContext'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { useAdjustPantryItem } from './api/usePantryMutations'
import { usePantryItems } from './api/usePantryItems'
import { PantryItemRow } from './components/PantryItemRow'
import { PantryItemSheet, type PantrySheetTarget } from './components/PantryItemSheet'
import { filterByStorage } from './domain/pantryCache'
import { storageTabs, type StorageTab } from './domain/storagePlace'

/** Skafferiet: every item of the household, filtered per storage place, kept live by the hub. */
export function PantryPage() {
  const { id: householdId } = useCurrentHousehold()
  const { data: items, error, refetch } = usePantryItems(householdId)
  const adjust = useAdjustPantryItem(householdId)
  const status = useHouseholdRealtimeStatus()
  const [tab, setTab] = useState<StorageTab>('all')
  const [openItemId, setOpenItemId] = useState<string | 'new' | null>(null)

  const openItem = items?.find((i) => i.id === openItemId)
  const target: PantrySheetTarget =
    openItemId === 'new' ? { mode: 'create' } : openItem ? { mode: 'edit', item: openItem } : null

  const shown = items ? filterByStorage(items, tab) : []

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Skafferi</h1>
        <Button type="button" size="sm" onClick={() => setOpenItemId('new')}>
          <Plus />
          Lägg till vara
        </Button>
      </header>
      {status === 'reconnecting' || status === 'offline' ? (
        <p role="status" className="text-sm text-muted-foreground">
          Återansluter…
        </p>
      ) : null}
      <Tabs value={tab} onValueChange={(value) => setTab(value as StorageTab)}>
        <TabsList className="w-full">
          {storageTabs.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab}>
          {!items && error ? (
            <ErrorRetry error={error} onRetry={() => void refetch()} />
          ) : !items ? (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Laddar">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {tab === 'all' ? 'Skafferiet är tomt.' : 'Inget här än.'}
            </p>
          ) : (
            <ul
              aria-label="Varor"
              className="divide-y divide-secondary rounded-[20px] bg-card px-3"
            >
              {shown.map((item) => (
                <PantryItemRow
                  key={item.id}
                  item={item}
                  onAdjust={(delta) => adjust.mutate({ itemId: item.id, delta })}
                  onOpen={() => setOpenItemId(item.id)}
                />
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
      <PantryItemSheet
        householdId={householdId}
        target={target}
        onClose={() => setOpenItemId(null)}
      />
    </div>
  )
}
