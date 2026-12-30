import { Fragment, useEffect, useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil, X } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { NameSheet } from '@/features/households/components/NameSheet'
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
import { useCreateGroceryList, useSetGroceryListShopper } from './api/useGroceryListMutations'
import {
  useAddGroceryCategory,
  useRemoveGroceryCategory,
  useRenameGroceryCategory,
  useReorderGroceryCategories,
} from './api/useGroceryCategoryMutations'
import { useGroceryList } from './api/useGroceryLists'
import { AddCategoryForm } from './components/AddCategoryForm'
import { CategoryAddItemForm } from './components/CategoryAddItemForm'
import { DragGhost } from './components/DragGhost'
import { DropGap } from './components/DropGap'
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
import { useDragLock } from './dragSupport'
import { useCategoryDrag } from './useCategoryDrag'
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
  const createFromDone = useCreateGroceryList(householdId)
  const navigate = useNavigate()
  const addCategory = useAddGroceryCategory(householdId, listId)
  const removeCategory = useRemoveGroceryCategory(householdId, listId)
  const reorderCategories = useReorderGroceryCategories(householdId, listId)
  const renameCategory = useRenameGroceryCategory(householdId, listId)
  const [renamingCategory, setRenamingCategory] = useState<GroceryCategoryResponse | null>(null)
  const { data: members } = useMembers(householdId)
  const [openItemId, setOpenItemId] = useState<string | null>(null)
  const status = useHouseholdRealtimeStatus()
  const toBuyHeadingId = useId()
  // A 404 also arrives after a remote delete, while the old data is still cached.
  const deleted = error instanceof ApiError && error.status === 404
  const items = list?.items ?? NO_ITEMS
  const categoryList = list?.categories ?? NO_CATEGORIES
  const categories = categoryNames(categoryList)
  const { toBuy, checked } = partitionItems(items)
  // Drag targets hold the unticked items only; the page shows ticked ones in place too.
  const groups = groupByCategory(toBuy, categoryList)
  const displayGroups = groupByCategory(items, categoryList)
  const lock = useDragLock()
  const [announcement, setAnnouncement] = useState('')
  const dnd = useItemDrag({
    items,
    groups,
    onMove: (request) => move.mutate(request),
    lock,
    announce: setAnnouncement,
  })
  const orderedCategories = [...categoryList].sort((a, b) => a.position - b.position)
  const catDnd = useCategoryDrag({
    categories: orderedCategories,
    onReorder: (categoryIds) => reorderCategories.mutate(categoryIds),
    lock,
    announce: setAnnouncement,
  })
  const justDropped = () => dnd.justDropped() || catDnd.justDropped()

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
    if (justDropped()) return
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
    if (!justDropped()) setOpenItemId(item.id)
  }
  const done = isDone(list)
  const renderRow = (item: GroceryItemResponse) => (
    <GroceryItemRow
      key={item.id}
      item={item}
      readOnly={done}
      onToggle={(isChecked) => toggle(item, isChecked)}
      onOpen={() => open(item)}
      drag={
        done || item.isChecked
          ? undefined
          : { handleProps: dnd.handleProps(item), state: dnd.rowDrag(item) }
      }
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
          {done ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={createFromDone.isPending}
              onClick={() =>
                createFromDone.mutate(
                  { name: list.name, copyFromListId: list.id },
                  {
                    onSuccess: (created) =>
                      void navigate(paths.groceryList(householdId, created.id)),
                    onError: () => toast.error('Kunde inte skapa en ny lista.'),
                  },
                )
              }
            >
              Använd som ny lista
            </Button>
          ) : (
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
        <div className="flex flex-col gap-3">
          <AddCategoryForm existing={categories} onAdd={(name) => addCategory.mutate(name)} />
        </div>
      )}
      {categories.length === 0 && (
        <p className="px-1 text-sm text-muted-foreground">
          Börja med att lägga till en kategori ovan, till exempel Frukt &amp; grönt, och lägg sedan
          till varor i den.
        </p>
      )}
      {!done && categories.length > 0 && (
        <p className="px-1 text-sm text-muted-foreground">
          Lägg till varor inom en kategori · dra ⠿ för att flytta en vara
        </p>
      )}
      {/* The negative margin takes back the spacing below the last group. */}
      <div className="-mb-4 flex flex-col">
        {displayGroups.map((group, index) => {
          const key = groupKey(group)
          // By index: a category name may hold spaces, which aria-labelledby would split.
          const headingId = `${toBuyHeadingId}-${index}`
          const name = group.category
          const all = name === null ? [] : itemsInCategory(items, name)
          const category = name === null ? undefined : categoryList.find((c) => c.name === name)
          const catDrag = category && !done ? catDnd.sectionDrag(category) : undefined
          const itemEnd = dnd.endGap(key)
          const showCard = group.items.length > 0 || dnd.dragging
          return (
            <Fragment key={`category:${key}`}>
              {name === null && catDnd.endGap && (
                <DropGap kind="category" open label={catDnd.placeholderName} />
              )}
              {/* A dragged category stays dimmed while its slot is its own; once the slot differs
                  it collapses out of its place (the height of the grid track animates to 0) and
                  the gap above the category it lands before opens. */}
              <div
                className={cn(
                  'grid grid-rows-[1fr] transition-[grid-template-rows] duration-[180ms] ease-out motion-reduce:transition-none',
                  catDrag?.dragged && 'grid-rows-[0fr]',
                  catDrag?.landed && 'animate-in fade-in-60 zoom-in-98 motion-reduce:animate-none',
                )}
              >
                <div className={cn('min-h-0', catDrag?.dragged && 'overflow-hidden')}>
                  {catDrag?.active && (
                    <DropGap
                      kind="category"
                      open={catDrag.gapBefore}
                      label={catDnd.placeholderName}
                    />
                  )}
                  <div className="pb-4">
                    <section
                      data-catzone={key}
                      data-cat-section={category && !done ? category.id : undefined}
                      data-category-frame
                      className={cn(
                        'flex flex-col gap-1 rounded-[24px] border border-border p-2 transition-colors',
                        catDrag?.lifted && 'opacity-40',
                        dnd.targetGroup === key && 'bg-primary/10 ring-2 ring-primary/40',
                      )}
                    >
                      <div className="flex items-center gap-2 px-1">
                        <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
                          {group.label}
                        </h2>
                        {name !== null && (
                          <span className="text-xs text-muted-foreground">
                            {categoryStatus(all)}
                          </span>
                        )}
                        {!done && category && (
                          <div className="ml-auto flex items-center gap-1">
                            {all.length === 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                aria-label={`Ta bort den tomma kategorin ${category.name}`}
                                onClick={() => removeCategory.mutate(category.id)}
                              >
                                <X aria-hidden className="size-4" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Byt namn på kategorin ${category.name}`}
                              onClick={() => setRenamingCategory(category)}
                            >
                              <Pencil aria-hidden className="size-4" />
                            </Button>
                            <button
                              type="button"
                              aria-label={`Flytta kategorin ${category.name}`}
                              data-cat-handle={category.id}
                              {...catDnd.handleProps(category)}
                              className="flex size-9 flex-none cursor-grab touch-none select-none items-center justify-center rounded-lg text-xl leading-none text-muted-foreground [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-ring"
                              style={{ touchAction: 'none' }}
                            >
                              <span aria-hidden="true">⠿</span>
                            </button>
                          </div>
                        )}
                      </div>
                      {showCard && (
                        <div
                          className={cn(
                            'rounded-[20px] bg-card px-3',
                            // An empty category's closed 0-px card would add a section gap, so
                            // the layout would shift when a drag starts: take the gap back.
                            group.items.length === 0 &&
                              !itemEnd &&
                              '-mb-1 transition-[margin] duration-[180ms] motion-reduce:transition-none',
                          )}
                        >
                          {group.items.length > 0 && (
                            <ul aria-labelledby={headingId} className="divide-y divide-secondary">
                              {group.items.map(renderRow)}
                            </ul>
                          )}
                          {dnd.dragging && (
                            <DropGap kind="item" open={itemEnd} label={dnd.placeholderName} />
                          )}
                        </div>
                      )}
                      {!done && name !== null && (
                        <CategoryAddItemForm
                          householdId={householdId}
                          listId={listId}
                          category={name}
                          existingNames={all.map((i) => i.name)}
                        />
                      )}
                    </section>
                  </div>
                </div>
              </div>
            </Fragment>
          )
        })}
        {displayGroups.every((g) => g.category !== null) && catDnd.endGap && (
          <DropGap kind="category" open label={catDnd.placeholderName} />
        )}
      </div>
      {!done && checked.length > 0 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => clearChecked.mutate({ itemIds: checked.map((i) => i.id) })}
          >
            Rensa avbockade
          </Button>
        </div>
      )}
      <div aria-live="assertive" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
      {dnd.ghost && (
        <DragGhost name={dnd.ghost.name} category={dnd.ghost.label} origin={dnd.ghost.origin} />
      )}
      {catDnd.ghost && (
        <DragGhost
          name={catDnd.ghost.name}
          category={null}
          origin={catDnd.ghost.origin}
          items={(groups.find((g) => g.category === catDnd.ghost?.name)?.items ?? []).map(
            (item) => item.name,
          )}
        />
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
          <NameSheet
            open={renamingCategory !== null}
            onOpenChange={(open) => {
              if (!open) setRenamingCategory(null)
            }}
            title="Byt namn på kategorin"
            initialName={renamingCategory?.name}
            maxLength={50}
            onSave={(name) =>
              renameCategory.mutateAsync({ categoryId: renamingCategory?.id ?? '', name })
            }
          />
          <CompleteListButton householdId={householdId} list={list} />
        </>
      )}
    </div>
  )
}
