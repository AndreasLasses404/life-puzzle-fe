import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { checkNewCategory } from '../domain/groceryCategory'

interface Props {
  /** The list's category names, to skip a name it already has. */
  existing: readonly string[]
  onAdd: (name: string) => void
}

/** "Ny kategori" row above the items. A blank name does nothing; a name already on the list is dropped. */
export function AddCategoryForm({ existing, onAdd }: Props) {
  const [name, setName] = useState('')
  return (
    <form
      noValidate
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const checked = checkNewCategory(existing, name)
        if (checked.kind === 'blank') return
        if (checked.kind === 'ok') onAdd(checked.name)
        setName('')
      }}
    >
      <Label htmlFor="grocery-new-category" className="sr-only">
        Ny kategori
      </Label>
      <Input
        id="grocery-new-category"
        className="h-10 flex-1 rounded-[12px] bg-card"
        placeholder="Ny kategori, t.ex. Mejeri"
        autoComplete="off"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" size="sm" variant="outline" className="h-10 rounded-[12px]">
        <Plus aria-hidden className="size-4" />
        Kategori
      </Button>
    </form>
  )
}
