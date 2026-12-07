import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import {
  getLastChosenMember,
  guessMyMemberId,
  setLastChosenMember,
} from '@/features/members/guessMyMemberId'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { ApiError } from '@/shared/api/apiError'
import type { MemberResponse, MonthDetailResponse, MonthEntryResponse } from '@/shared/api/types'
import { formatAmountForInput } from '@/shared/domain/money'
import { useAuth } from '@/shared/auth/useAuth'
import { errorMessage } from '@/shared/i18n/errorMessages'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog'
import { FormError } from '@/shared/ui/FormError'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { ResponsiveSheet } from '@/shared/ui/ResponsiveSheet'
import { useCreateEntry, useDeleteEntry, useUpdateEntry } from '../api/useEntryMutations'
import { entryFormSchema, type EntryFormInput, type EntryFormValues } from '../entryForm'
import { canWriteEntry } from '../domain/entryWriteAccess'
import type { EntryKind } from '../entryKind'

export interface EntrySheetInitial {
  kind: EntryKind
  entry?: MonthEntryResponse
}

interface Props {
  householdId: string
  month: MonthDetailResponse
  members: MemberResponse[]
  initial?: EntrySheetInitial
  open: boolean
  onOpenChange: (open: boolean) => void
}

const KIND_LABEL: Record<EntryKind, string> = { expense: 'Utgift', income: 'Inkomst' }
const KINDS: EntryKind[] = ['expense', 'income']

export function EntrySheet({ initial, open, onOpenChange, ...rest }: Props) {
  const initialKind = initial?.kind ?? 'expense'
  // The title follows the kind segment, so the kind lives here; reset it each time the sheet opens.
  const [kind, setKind] = useState(initialKind)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setKind(initialKind)
  }
  const title = `${initial?.entry ? 'Ändra' : 'Ny'} ${KIND_LABEL[kind].toLowerCase()}`
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title={title}>
      <EntryForm
        initial={initial}
        kind={kind}
        onKindChange={setKind}
        onClose={() => onOpenChange(false)}
        {...rest}
      />
    </ResponsiveSheet>
  )
}

function EntryForm({
  householdId,
  month,
  members,
  initial,
  kind,
  onKindChange,
  onClose,
}: Omit<Props, 'open' | 'onOpenChange'> & {
  kind: EntryKind
  onKindChange: (kind: EntryKind) => void
  onClose: () => void
}) {
  const { user } = useAuth()
  const entry = initial?.entry
  const [error, setError] = useState<unknown>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const create = useCreateEntry(householdId, month.id)
  const update = useUpdateEntry(householdId, month.id)
  const remove = useDeleteEntry(householdId, month.id)
  const pending = create.isPending || update.isPending || remove.isPending

  const caller = useCurrentHousehold()
  const participants = members.filter(
    (m) => month.participantIds.includes(m.id) && canWriteEntry(caller.memberId, caller.role, m),
  )
  const guessedMemberId = user
    ? guessMyMemberId(members, month.participantIds, user, getLastChosenMember(householdId))
    : null
  const defaultMemberId =
    entry?.memberId ?? (participants.some((m) => m.id === guessedMemberId) ? guessedMemberId : null)

  const { register, handleSubmit, setValue, control, formState } = useForm<
    EntryFormInput,
    unknown,
    EntryFormValues
  >({
    resolver: zodResolver(entryFormSchema),
    defaultValues: {
      kind,
      memberId: defaultMemberId ?? '',
      description: entry?.description ?? '',
      amount: entry ? formatAmountForInput(entry.amount) : '',
    },
  })
  const { errors } = formState
  const memberId = useWatch({ control, name: 'memberId' })

  function handleError(e: unknown) {
    if (e instanceof ApiError && e.status === 404) {
      onClose()
      toast.error(errorMessage(e))
      return
    }
    setError(e)
  }

  function onSubmit(values: EntryFormValues) {
    setError(null)
    const callbacks = {
      onSuccess: () => {
        setLastChosenMember(householdId, values.memberId)
        onClose()
      },
      onError: handleError,
    }
    if (entry) update.mutate({ ...values, entryId: entry.id }, callbacks)
    else create.mutate(values, callbacks)
  }

  function onDelete() {
    if (!entry) return
    setError(null)
    setConfirmingDelete(false)
    remove.mutate({ kind, entryId: entry.id }, { onSuccess: onClose, onError: handleError })
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div
        role="radiogroup"
        aria-label="Typ"
        className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1"
      >
        {KINDS.map((k) => (
          <Button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            variant={kind === k ? 'default' : 'ghost'}
            disabled={entry !== undefined}
            onClick={() => {
              setValue('kind', k)
              onKindChange(k)
            }}
          >
            {KIND_LABEL[k]}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="entry-amount">Belopp</Label>
        <Input
          id="entry-amount"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          aria-invalid={errors.amount ? true : undefined}
          {...register('amount')}
        />
        {errors.amount && <p className="text-destructive text-sm">{errors.amount.message}</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="entry-description">Beskrivning</Label>
        <Input
          id="entry-description"
          autoComplete="off"
          aria-invalid={errors.description ? true : undefined}
          {...register('description')}
        />
        {errors.description && (
          <p className="text-destructive text-sm">{errors.description.message}</p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span id="entry-member-label" className="text-sm font-medium">
          Vem
        </span>
        <div
          role="radiogroup"
          aria-labelledby="entry-member-label"
          className="flex flex-wrap gap-2"
        >
          {participants.map((m) => (
            <Button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={memberId === m.id}
              variant={memberId === m.id ? 'default' : 'outline'}
              onClick={() => setValue('memberId', m.id, { shouldValidate: formState.isSubmitted })}
            >
              {m.name}
            </Button>
          ))}
        </div>
        {errors.memberId && <p className="text-destructive text-sm">{errors.memberId.message}</p>}
      </div>
      <FormError error={error} />
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={pending}>
          {entry ? 'Spara' : 'Lägg till'}
        </Button>
        {entry && (
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() => setConfirmingDelete(true)}
          >
            Ta bort
          </Button>
        )}
      </div>
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ta bort posten?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete}>Ta bort</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}
