import { useEffect, useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { ApiError } from '@/shared/api/apiError'
import type {
  GroceryCategoryResponse,
  GroceryItemResponse,
  GroceryListResponse,
} from '@/shared/api/types'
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
import { useAddGroceryCategory, useRemoveGroceryCategory } from './api/useGroceryCategoryMutations'
import { useGroceryList } from './api/useGroceryLists'
import { AddCategoryForm } from './components/AddCategoryForm'
import { CategoryAddItemForm } from './components/CategoryAddItemForm'
import { DragGhost } from './components/DragGhost'
import { GroceryItemRow } from './components/GroceryItemRow'
import { GroceryItemSheet } from './components/GroceryItemSheet'
import { GroceryListMenu } from './components/GroceryListMenu'
import { CompleteListButton } from './components/CompleteListButton'
import { cn } from '@/shared/lib/cn'
import { Button } from '@/shared/ui/button'
import { groceryListKeys } from './api/groceryListKeys'
import { groupByCategory, itemsInCategory, partitionItems, removeList } from './domain/groceryCache'
import { categoryNames, categoryStatus } from './domain/groceryCategory'
import { groupKey } from './domain/groceryDrag'
import { completedByText, isDone, listDate, shopperText } from './domain/groceryOverview'
import { useItemDrag } from './useItemDrag'
import { useHouseholdRealtimeStatus } from '@/features/households/realtime/HouseholdRealtimeStatusContext'

const NO_ITEMS: GroceryItemResponse[] = []
const NO_CATEGORIES: GroceryCategoryResponse[] = []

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
  const addCategory = useAddGroceryCategory(householdId, listId)
  const removeCategory = useRemoveGroceryCategory(householdId, listId)
  const { data: members } = useMembers(householdId)
  const [openItemId, setOpenItemId] = useState<string | null>(null)
  const status = useHouseholdRealtimeStatus()
  const checkedHeadingId = useId()
  const toBuyHeadingId = useId()
  // A 404 also arrives after a remote delete, while the old data is still cached.
  const deleted = error instanceof ApiError && error.status === 404
  const items = list?.items ?? NO_ITEMS
  const categoryList = list?.categories ?? NO_CATEGORIES
  const categories = categoryNames(categoryList)
  const { toBuy, checked } = partitionItems(items)
  const groups = groupByCategory(toBuy, categoryList)
  const dnd = useItemDrag({ items, groups, onMove: (request) => move.mutate(request) })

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
        <div hidden={dnd.dragging} className="flex flex-col gap-3">
          <AddCategoryForm existing={categories} onAdd={(name) => addCategory.mutate(name)} />
        </div>
      )}
      {categories.length === 0 && (
        <p className="px-1 text-sm text-muted-foreground">
          Börja med att lägga till en kategori ovan, till exempel Frukt &amp; grönt, och lägg sedan
          till varor i den.
        </p>
      )}
      {!done && categories.length > 0 && !dnd.dragging && (
        <p className="px-1 text-sm text-muted-foreground">
          Lägg till varor inom en kategori · dra ⠿ för att flytta en vara
        </p>
      )}
      {groups.map((group, index) => {
        const key = groupKey(group)
        // By index: a category name may hold spaces, which aria-labelledby would split.
        const headingId = `${toBuyHeadingId}-${index}`
        const name = group.category
        const all = name === null ? [] : itemsInCategory(items, name)
        const category = name === null ? undefined : categoryList.find((c) => c.name === name)
        return (
          <section
            key={`category:${key}`}
            data-catzone={key}
            className={cn(
              'flex flex-col gap-1 rounded-[24px] transition-colors',
              dnd.targetGroup === key && 'bg-primary/10 ring-2 ring-primary/40',
            )}
          >
            <div className="flex items-center gap-2 px-1">
              <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
                {group.label}
              </h2>
              {name !== null && (
                <span className="text-xs text-muted-foreground">{categoryStatus(all)}</span>
              )}
              {!done && category && all.length === 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-7"
                  aria-label={`Ta bort den tomma kategorin ${category.name}`}
                  onClick={() => removeCategory.mutate(category.id)}
                >
                  <X aria-hidden className="size-4" />
                </Button>
              )}
            </div>
            {group.items.length > 0 && (
              <ul
                aria-labelledby={headingId}
                className="divide-y divide-secondary rounded-[20px] bg-card px-3"
              >
                {group.items.map(renderRow)}
              </ul>
            )}
            {dnd.dropZoneGroup === key && <DropHere />}
            {!done && name !== null && (
              // Hidden, not unmounted, during a drag so a half-typed name survives it.
              <CategoryAddItemForm
                householdId={householdId}
                listId={listId}
                category={name}
                existingNames={all.map((i) => i.name)}
                hidden={dnd.dragging}
              />
            )}
          </section>
        )
      })}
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
            categories={categories}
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
