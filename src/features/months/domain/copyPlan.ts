import type { MonthDetailResponse, MonthResponse } from '@/shared/api/types'
import { compareYearMonth, type YearMonth } from '@/shared/domain/yearMonth'
import type { EntryKind } from '@/features/entries/entryKind'

export type CopyCandidate = {
  key: string
  kind: EntryKind
  memberId: string
  description: string
  amount: number
  checked: boolean
  disabled: boolean
}

/** The latest month strictly before `target`, or null. */
export function findSourceMonth(months: MonthResponse[], target: YearMonth): MonthResponse | null {
  return months
    .filter((m) => compareYearMonth(m, target) < 0)
    .reduce<MonthResponse | null>(
      (latest, m) => (latest === null || compareYearMonth(m, latest) > 0 ? m : latest),
      null,
    )
}

/**
 * Incomes then expenses of `source`. Entries of non-participants are disabled and unchecked.
 * Edits (amount, unchecked) from `previous` are kept by key while the entry stays enabled.
 */
export function buildCopyCandidates(
  source: MonthDetailResponse,
  participantIds: string[],
  previous: CopyCandidate[] = [],
): CopyCandidate[] {
  const before = new Map(previous.map((c) => [c.key, c]))
  const toCandidate = (kind: EntryKind) => (entry: MonthDetailResponse['incomes'][number]) => {
    const prev = before.get(entry.id)
    const disabled = !participantIds.includes(entry.memberId)
    return {
      key: entry.id,
      kind,
      memberId: entry.memberId,
      description: entry.description,
      amount: prev?.amount ?? entry.amount,
      checked: !disabled && (prev && !prev.disabled ? prev.checked : true),
      disabled,
    }
  }
  return [
    ...source.incomes.map(toCandidate('income')),
    ...source.expenses.map(toCandidate('expense')),
  ]
}
