import { useEffect, useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { ApiError } from '@/shared/api/apiError'
import type { GroceryItemResponse, GroceryListResponse } from '@/shared/api/types'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import {
  useClearCheckedItems,
  useMoveGroceryItem,
  useUpdateGroceryItem,
} from './api/useGroceryItemMutations'
import { useMembers } from '@/features/members/api/useMembers'
import { useSetGroceryListShopper } from './api/useGroceryListMutations'
import { useGroceryList } from './api/useGroceryLists'
import { AddItemForm } from './components/AddItemForm'
import { DragGhost } from './components/DragGhost'
import { GroceryItemRow } from './components/GroceryItemRow'
import { GroceryItemSheet } from './components/GroceryItemSheet'
import { GroceryListMenu } from './components/GroceryListMenu'
import { CompleteListButton } from './components/CompleteListButton'
import { cn } from '@/shared/lib/cn'
import { Button } from '@/shared/ui/button'
import { groceryListKeys } from './api/groceryListKeys'
import { groupByCategory, partitionItems, removeList } from './domain/groceryCache'
import { groupKey } from './domain/groceryDrag'
import { completedByText, isDone, listDate, shopperText } from './domain/groceryOverview'
import { useItemDrag } from './useItemDrag'
import { useHouseholdRealtimeStatus } from '@/features/households/realtime/HouseholdRealtimeStatusContext'

const NO_ITEMS: GroceryItemResponse[] = []

export function GroceryListPage() {
  const { listId = '' } = useParams()
  const { id: householdId, memberId } = useCurrentHousehold()
  return (
    <GroceryListView key={listId} householdId={householdId} listId={listId} memberId={memberId} />
  )
}

function GroceryListView({
  householdId,
  listId,
  memberId,
}: {
  householdId: string
  listId: string
  memberId: string
}) {
  const { data: list, error, refetch } = useGroceryList(householdId, listId)
  const queryClient = useQueryClient()
  const update = useUpdateGroceryItem(householdId, listId)
  const move = useMoveGroceryItem(householdId, listId)
  const clearChecked = useClearCheckedItems(householdId, listId)
  const setShopper = useSetGroceryListShopper(householdId, listId)
  const { data: members } = useMembers(householdId)
  const [openItemId, setOpenItemId] = useState<string | null>(null)
  const status = useHouseholdRealtimeStatus()
  const checkedHeadingId = useId()
  const toBuyHeadingId = useId()
  // A 404 also arrives after a remote delete, while the old data is still cached.
  const deleted = error instanceof ApiError && error.status === 404
  const items = list?.items ?? NO_ITEMS
  const { toBuy, checked } = partitionItems(items)
  const groups = groupByCategory(toBuy)
  // Headings only once something is categorised; otherwise the flat list stays as it was.
  const grouped = groups.some((g) => g.category !== null)
  const dnd = useItemDrag({ items, groups, grouped, onMove: (request) => move.mutate(request) })

  useEffect(() => {
    if (!deleted) return
    // The lists may still hold it (missed delete event): drop it so the overview doesn't show it.
    queryClient.setQueryData<GroceryListResponse[]>(groceryListKeys.lists(householdId), (lists) =>
      removeList(lists, listId),
    )
    toast('Listan togs bort.', { id: 'grocery-list-deleted' })
  }, [deleted, householdId, listId, queryClient])

  if (deleted) return <Navigate to={paths.groceryLists(householdId)} replace />
  if (!list && error) return <ErrorRetry error={error} onRetry={() => void refetch()} />
  if (!list)
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Laddar">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    )

  const toggle = (item: GroceryItemResponse, isChecked: boolean) => {
    if (dnd.justDropped()) return
    update.mutate({
      itemId: item.id,
      name: item.name,
      quantity: item.quantity ?? null,
      isChecked,
      category: item.category ?? null,
      pantryItemId: item.pantryItemId ?? null,
      pantryQuantity: item.pantryQuantity ?? null,
    })
  }
  const open = (item: GroceryItemResponse) => {
    if (!dnd.justDropped()) setOpenItemId(item.id)
  }
  const done = isDone(list)
  const renderRow = (item: GroceryItemResponse) => (
    <GroceryItemRow
      key={item.id}
      item={item}
      readOnly={done}
      onToggle={(isChecked) => toggle(item, isChecked)}
      onOpen={() => open(item)}
      drag={done ? undefined : { handleProps: dnd.handleProps(item), state: dnd.rowDrag(item) }}
    />
  )

  const shopperId = list.shopperMemberId ?? null
  const iAmShopper = shopperId !== null && shopperId === memberId
  const subtitle = done
    ? `${listDate(list)} · ${list.items.length} varor · ${completedByText(list.completedByMemberId, members)}`
    : `${listDate(list)} · ${toBuy.length} kvar · ${shopperText(shopperId, members)}`

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <Link
          to={paths.groceryLists(householdId)}
          className="text-sm text-muted-foreground hover:underline"
        >
          Alla listor
        </Link>
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold">{list.name}</h1>
          <GroceryListMenu householdId={householdId} list={list} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{subtitle}</p>
          {!done && (
            <Button
              type="button"
              size="sm"
              variant={iAmShopper ? 'default' : 'outline'}
              aria-pressed={iAmShopper}
              onClick={() => setShopper.mutate(iAmShopper ? null : memberId)}
            >
              Jag handlar
            </Button>
          )}
        </div>
      </header>
      {status === 'reconnecting' || status === 'offline' ? (
        <p role="status" className="text-sm text-muted-foreground">
          Återansluter…
        </p>
      ) : null}
      {!done && (
        // Hidden, not unmounted, during a drag so a half-typed name survives it.
        <div hidden={dnd.dragging}>
          <AddItemForm householdId={householdId} listId={listId} />
        </div>
      )}
      {grouped ? (
        groups.map((group) => {
          const key = groupKey(group)
          const headingId = `${toBuyHeadingId}-${key}`
          return (
            <section
              key={headingId}
              data-catzone={key}
              className={cn(
                'flex flex-col gap-1 rounded-[24px] transition-colors',
                dnd.targetGroup === key && 'bg-primary/10 ring-2 ring-primary/40',
              )}
            >
              <h2 id={headingId} className="px-1 text-sm font-medium text-muted-foreground">
                {group.label}
              </h2>
              <ul
                aria-labelledby={headingId}
                className="divide-y divide-secondary rounded-[20px] bg-card px-3"
              >
                {group.items.map(renderRow)}
              </ul>
              {dnd.dropZoneGroup === key && <DropHere />}
            </section>
          )
        })
      ) : (
        <ul
          aria-label="Att köpa"
          data-catzone={groups[0] ? groupKey(groups[0]) : 'none'}
          className="divide-y divide-secondary rounded-[20px] bg-card px-3"
        >
          {groups.flatMap((group) => group.items).map(renderRow)}
        </ul>
      )}
      {checked.length > 0 && (
        <section aria-labelledby={checkedHeadingId} className="flex flex-col gap-1">
          <div className="flex items-center justify-between px-1">
            <h2 id={checkedHeadingId} className="text-sm font-medium text-muted-foreground">
              {`Avbockat (${checked.length})`}
            </h2>
            {!done && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => clearChecked.mutate({ itemIds: checked.map((i) => i.id) })}
              >
                Rensa
              </Button>
            )}
          </div>
          <ul
            aria-label="Avbockat"
            className="divide-y divide-secondary rounded-[20px] bg-card px-3"
          >
            {checked.map((item) => (
              <GroceryItemRow
                key={item.id}
                item={item}
                readOnly={done}
                onToggle={(isChecked) => toggle(item, isChecked)}
                onOpen={() => open(item)}
              />
            ))}
          </ul>
        </section>
      )}
      <div aria-live="assertive" aria-atomic="true" className="sr-only">
        {dnd.announcement}
      </div>
      {dnd.ghost && (
        <DragGhost name={dnd.ghost.name} category={dnd.ghost.label} origin={dnd.ghost.origin} />
      )}
      {!done && (
        <>
          <GroceryItemSheet
            householdId={householdId}
            listId={listId}
            item={list.items.find((i) => i.id === openItemId) ?? null}
            onClose={() => setOpenItemId(null)}
          />
          <CompleteListButton householdId={householdId} list={list} />
        </>
      )}
    </div>
  )
}

/** Shown at the end of the category the pointer is over, but not over a row. */
function DropHere() {
  return (
    <div
      aria-hidden="true"
      className="mx-2 mb-2 flex h-[38px] items-center justify-center rounded-[10px] border-2 border-dashed border-primary text-xs font-bold text-primary"
    >
      Släpp här
    </div>
  )
}
