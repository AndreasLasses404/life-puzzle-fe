import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ApiError, unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import type { YearMonth } from '@/shared/domain/yearMonth'
import type { CopyCandidate } from '../domain/copyPlan'
import { monthKeys } from './monthKeys'

export interface CreateMonthInput {
  ym: YearMonth
  foodBudget: number
  participantIds: string[]
  entries: CopyCandidate[]
}

export type CreateOutcome = { monthId: string; failed: CopyCandidate[] } | { alreadyExists: true }

export function useCreateMonthWithEntries(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  const monthId = useRef<string | null>(null)
  const [isPending, setIsPending] = useState(false)

  const createMonth = useMutation({
    meta: { silent: true },
    mutationFn: async ({ ym, foodBudget, participantIds }: CreateMonthInput) =>
      unwrap(
        await api.POST('/api/households/{householdId}/months', {
          params: { path: { householdId } },
          body: { year: ym.year, month: ym.month, foodBudget, participantIds },
        }),
      ),
  })

  /** Makes the page pick up the new month (the list key prefixes the detail key). */
  function finish() {
    void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
  }

  async function postEntry(id: string, { kind, memberId, description, amount }: CopyCandidate) {
    const path = { householdId, monthId: id }
    const body = { memberId, description, amount }
    unwrap(
      kind === 'expense'
        ? await api.POST('/api/households/{householdId}/months/{monthId}/expenses', {
            params: { path },
            body,
          })
        : await api.POST('/api/households/{householdId}/months/{monthId}/incomes', {
            params: { path },
            body,
          }),
    )
  }

  /** Sequential on purpose: keeps the entries' creation order and the failure list ordered. */
  async function postEntries(id: string, entries: CopyCandidate[]): Promise<CreateOutcome> {
    const failed: CopyCandidate[] = []
    for (const entry of entries.filter((e) => e.checked)) {
      try {
        await postEntry(id, entry)
      } catch {
        failed.push(entry)
      }
    }
    if (failed.length === 0) finish()
    return { monthId: id, failed }
  }

  async function run(work: () => Promise<CreateOutcome>): Promise<CreateOutcome> {
    setIsPending(true)
    try {
      return await work()
    } finally {
      setIsPending(false)
    }
  }

  return {
    isPending,
    finish,
    create: (input: CreateMonthInput) =>
      run(async () => {
        try {
          const month = await createMonth.mutateAsync(input)
          monthId.current = month.id
          return await postEntries(month.id, input.entries)
        } catch (e) {
          if (e instanceof ApiError && e.errorCode === 'Month.AlreadyExists') {
            finish()
            return { alreadyExists: true }
          }
          throw e
        }
      }),
    retry: (failed: CopyCandidate[]) =>
      run(() => {
        if (monthId.current === null) throw new Error('retry() before create()')
        return postEntries(monthId.current, failed)
      }),
  }
}
