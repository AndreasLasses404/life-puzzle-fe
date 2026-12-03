import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap, UNKNOWN_MEMBER } from '@/features/settlement/memberNames'
import type { MemberResponse, MonthDetailResponse } from '@/shared/api/types'
import { formatAmountForInput, positiveAmountSchema } from '@/shared/domain/money'
import { formatYearMonth, monthName, type YearMonth } from '@/shared/domain/yearMonth'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Skeleton } from '@/shared/ui/skeleton'
import { useCreateMonthWithEntries } from '../api/useCreateMonthWithEntries'
import { useMonthDetail } from '../api/useMonthDetail'
import { useMonths } from '../api/useMonths'
import { buildCopyCandidates, findSourceMonth, type CopyCandidate } from '../domain/copyPlan'
import {
  foodBudgetFormSchema,
  type FoodBudgetFormInput,
  type FoodBudgetFormValues,
} from '../foodBudgetForm'

interface Props {
  householdId: string
  ym: YearMonth
  onCancel: () => void
}

export function CreateMonthForm({ householdId, ym, onCancel }: Props) {
  const months = useMonths(householdId)
  const members = useMembers(householdId)
  const source = months.data ? findSourceMonth(months.data, ym) : null
  const sourceDetail = useMonthDetail(householdId, source?.id)
  const error = months.error ?? members.error ?? sourceDetail.error
  const ready = months.data && members.data && (source === null || sourceDetail.data)

  if (error) return <p role="alert">{errorMessage(error)}</p>
  if (!ready) return <Skeleton className="h-40 w-full" aria-label="Laddar" />
  return (
    <CreateMonthFormBody
      householdId={householdId}
      ym={ym}
      members={members.data}
      source={sourceDetail.data ?? null}
      onCancel={onCancel}
    />
  )
}

interface BodyProps extends Props {
  members: MemberResponse[]
  source: MonthDetailResponse | null
}

function CreateMonthFormBody({ householdId, ym, members, source, onCancel }: BodyProps) {
  const creator = useCreateMonthWithEntries(householdId)
  const initialParticipants = source?.participantIds ?? members.map((m) => m.id)
  const [candidates, setCandidates] = useState<CopyCandidate[]>(() =>
    source ? buildCopyCandidates(source, initialParticipants) : [],
  )
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(candidates.map((c) => [c.key, formatAmountForInput(c.amount)])),
  )
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<unknown>(null)
  const [failed, setFailed] = useState<CopyCandidate[] | null>(null)
  const names = memberNameMap(members)

  const { register, handleSubmit, setValue, control, formState } = useForm<
    FoodBudgetFormInput,
    unknown,
    FoodBudgetFormValues
  >({
    resolver: zodResolver(foodBudgetFormSchema),
    defaultValues: {
      foodBudget: source ? formatAmountForInput(source.foodBudget) : '',
      participantIds: initialParticipants,
    },
  })
  const { errors } = formState
  const participantIds = useWatch({ control, name: 'participantIds' })

  function toggleParticipant(id: string, checked: boolean) {
    const next = checked ? [...participantIds, id] : participantIds.filter((p) => p !== id)
    setValue('participantIds', next, { shouldValidate: formState.isSubmitted })
    if (source) setCandidates((prev) => buildCopyCandidates(source, next, prev))
  }

  function toggleEntry(key: string, checked: boolean) {
    setCandidates((prev) => prev.map((c) => (c.key === key ? { ...c, checked } : c)))
  }

  function editAmount(key: string, text: string) {
    setTexts((prev) => ({ ...prev, [key]: text }))
    setRowErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key)))
    const parsed = positiveAmountSchema.safeParse(text)
    if (parsed.success)
      setCandidates((prev) => prev.map((c) => (c.key === key ? { ...c, amount: parsed.data } : c)))
  }

  async function submit(values: FoodBudgetFormValues) {
    setError(null)
    const nextErrors: Record<string, string> = {}
    for (const c of candidates.filter((c) => c.checked)) {
      const parsed = positiveAmountSchema.safeParse(texts[c.key] ?? '')
      if (!parsed.success) nextErrors[c.key] = parsed.error.issues[0]?.message ?? 'Ogiltigt belopp'
    }
    setRowErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    try {
      const outcome = await creator.create({ ym, entries: candidates, ...values })
      if ('failed' in outcome && outcome.failed.length > 0) setFailed(outcome.failed)
    } catch (e) {
      setError(e)
    }
  }

  async function retry(entries: CopyCandidate[]) {
    setError(null)
    try {
      const outcome = await creator.retry(entries)
      if ('failed' in outcome) setFailed(outcome.failed.length > 0 ? outcome.failed : null)
    } catch (e) {
      setError(e)
    }
  }

  if (failed) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="font-medium">
          {`${failed.length} ${failed.length === 1 ? 'post' : 'poster'} kunde inte kopieras`}
        </p>
        <ul className="flex flex-col gap-1">
          {failed.map((c) => (
            <li key={c.key}>{`${c.description} (${names.get(c.memberId) ?? UNKNOWN_MEMBER})`}</li>
          ))}
        </ul>
        {error !== null && (
          <p role="alert" className="text-destructive text-sm">
            {errorMessage(error)}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="button" disabled={creator.isPending} onClick={() => void retry(failed)}>
            Försök igen
          </Button>
          <Button type="button" variant="outline" onClick={creator.finish}>
            Hoppa över
          </Button>
        </div>
      </div>
    )
  }

  const sourceLabel = source ? `Kopiera från ${monthName(source.month)}` : null
  return (
    <form
      onSubmit={(e) => void handleSubmit(submit)(e)}
      className="mx-auto flex w-full max-w-xl flex-col gap-4"
      noValidate
    >
      <h2 className="text-lg font-semibold">{`Skapa ${formatYearMonth(ym)}`}</h2>
      <div className="flex flex-col gap-2">
        <Label htmlFor="new-food-budget">Matbudget</Label>
        <Input
          id="new-food-budget"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={errors.foodBudget ? true : undefined}
          {...register('foodBudget')}
        />
        {errors.foodBudget && (
          <p className="text-destructive text-sm">{errors.foodBudget.message}</p>
        )}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Deltagare</legend>
        {members.map((m) => (
          <div key={m.id} className="flex items-center gap-2">
            <Checkbox
              id={`new-participant-${m.id}`}
              checked={participantIds.includes(m.id)}
              onCheckedChange={(checked) => toggleParticipant(m.id, checked === true)}
            />
            <Label htmlFor={`new-participant-${m.id}`}>{m.name}</Label>
          </div>
        ))}
        {errors.participantIds && (
          <p className="text-destructive text-sm">{errors.participantIds.message}</p>
        )}
      </fieldset>
      {sourceLabel && (
        <fieldset className="flex flex-col gap-4" aria-label={sourceLabel}>
          <legend className="text-sm font-medium">{sourceLabel}</legend>
          <ChecklistGroup
            title="Inkomster"
            rows={candidates.filter((c) => c.kind === 'income')}
            names={names}
            texts={texts}
            rowErrors={rowErrors}
            onToggle={toggleEntry}
            onEdit={editAmount}
          />
          <ChecklistGroup
            title="Utgifter"
            rows={candidates.filter((c) => c.kind === 'expense')}
            names={names}
            texts={texts}
            rowErrors={rowErrors}
            onToggle={toggleEntry}
            onEdit={editAmount}
          />
        </fieldset>
      )}
      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(error)}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={creator.isPending}>
          Skapa månad
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Avbryt
        </Button>
      </div>
    </form>
  )
}

interface GroupProps {
  title: string
  rows: CopyCandidate[]
  names: Map<string, string>
  texts: Record<string, string>
  rowErrors: Record<string, string>
  onToggle: (key: string, checked: boolean) => void
  onEdit: (key: string, text: string) => void
}

function ChecklistGroup({ title, rows, names, texts, rowErrors, onToggle, onEdit }: GroupProps) {
  if (rows.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-muted-foreground text-sm">{title}</h3>
      {rows.map((c) => {
        const memberName = names.get(c.memberId) ?? UNKNOWN_MEMBER
        const errorId = `row-error-${c.key}`
        return (
          <div key={c.key} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={c.checked}
                disabled={c.disabled}
                aria-label={`${c.description} ${memberName}`}
                onCheckedChange={(checked) => onToggle(c.key, checked === true)}
              />
              <span className="flex-1">
                {c.description}
                <span className="text-muted-foreground">{` · ${memberName}`}</span>
                {c.disabled && (
                  <span className="text-muted-foreground block text-xs">Inte deltagare</span>
                )}
              </span>
              <Input
                className="w-28"
                inputMode="decimal"
                autoComplete="off"
                disabled={c.disabled}
                aria-label={`Belopp för ${c.description}`}
                aria-invalid={rowErrors[c.key] ? true : undefined}
                aria-describedby={rowErrors[c.key] ? errorId : undefined}
                value={texts[c.key] ?? ''}
                onChange={(e) => onEdit(c.key, e.target.value)}
              />
            </div>
            {rowErrors[c.key] && (
              <p id={errorId} className="text-destructive text-sm">
                {rowErrors[c.key]}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
