import { useId, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { FormError } from '@/shared/ui/FormError'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useAddGroceryItem } from '../api/useGroceryItemMutations'
import { checkNewItem } from '../domain/groceryCategory'

/**
 * Add field at the end of a category. Adds the typed name to that category and keeps focus so
 * several items can be typed in a row. A blank name does nothing; a name the category already has
 * is dropped.
 */
export function CategoryAddItemForm({
  householdId,
  listId,
  category,
  existingNames,
  hidden,
}: {
  householdId: string
  listId: string
  /** The category's stored name, sent as the new item's category. */
  category: string
  /** Names of all items in the category, ticked ones included. */
  existingNames: readonly string[]
  /** Hidden, not unmounted, so a half-typed name survives (e.g. during a drag). */
  hidden?: boolean
}) {
  const add = useAddGroceryItem(householdId, listId)
  const inputId = useId()
  const errorId = useId()
  const input = useRef<HTMLInputElement | null>(null)
  const [name, setName] = useState('')
  const [tooLong, setTooLong] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)

  async function submit() {
    if (pending) return
    const checked = checkNewItem(existingNames, name)
    setError(null)
    setTooLong(checked.kind === 'too-long')
    if (checked.kind === 'blank' || checked.kind === 'too-long') return
    if (checked.kind === 'duplicate') {
      setName('')
      return
    }
    setPending(true)
    try {
      await add.mutateAsync({ name: checked.name, quantity: null, category })
      setName('')
      input.current?.focus()
    } catch (e) {
      setError(e)
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      hidden={hidden}
      noValidate
      className="flex flex-col gap-1 px-1"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="flex items-center gap-2">
        <Label htmlFor={inputId} className="sr-only">
          {`Lägg till vara i ${category}`}
        </Label>
        <Input
          id={inputId}
          ref={input}
          className="h-10 flex-1 rounded-[12px] bg-card"
          placeholder={`Lägg till i ${category}`}
          autoComplete="off"
          value={name}
          aria-invalid={tooLong ? true : undefined}
          aria-describedby={tooLong ? errorId : undefined}
          onChange={(e) => {
            setName(e.target.value)
            setTooLong(false)
          }}
        />
        {name.trim() !== '' && (
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={pending}
            className="h-10 rounded-[12px]"
          >
            <Plus aria-hidden className="size-4" />
            Lägg till
          </Button>
        )}
      </div>
      {tooLong && (
        <p id={errorId} className="text-destructive text-sm">
          Högst 200 tecken
        </p>
      )}
      <FormError error={error} />
    </form>
  )
}
