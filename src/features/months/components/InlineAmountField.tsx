import { useId, useState } from 'react'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { amountSchema, formatAmountForInput } from '@/shared/domain/money'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

interface Props {
  label: string
  /** The saved amount. The field follows it whenever it changes, e.g. after another device edits. */
  value: number
  /** Without it the amount is plain text, e.g. on a settled month. */
  editable: boolean
  /** An empty field means 0 instead of being invalid. */
  emptyMeansZero?: boolean
  /** Saves a changed, valid amount; resolves true when it was saved. */
  onCommit: (amount: number) => Promise<boolean>
}

/** A labelled amount that saves on blur or Enter, and only when it is valid and changed. */
export function InlineAmountField({ label, value, editable, emptyMeansZero, onCommit }: Props) {
  const id = useId()
  const formatMoney = useFormatMoney()
  const [text, setText] = useState(formatAmountForInput(value))
  const [syncedValue, setSyncedValue] = useState(value)
  const [message, setMessage] = useState<string | null>(null)
  // The text last sent, so that Enter followed by blur does not send twice.
  const [sent, setSent] = useState<string | null>(null)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setText(formatAmountForInput(value))
    setMessage(null)
    setSent(null)
  }

  if (!editable) {
    return (
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-muted-foreground">{label}</span>
        <span className="font-bold tabular-nums">{formatMoney(value)}</span>
      </div>
    )
  }

  function commit() {
    if (text === sent) return
    let amount = 0
    if (!(emptyMeansZero && text.trim() === '')) {
      const parsed = amountSchema.safeParse(text)
      if (!parsed.success) {
        setMessage(parsed.error.issues[0]?.message ?? 'Ogiltigt belopp')
        return
      }
      amount = parsed.data
    }
    setMessage(null)
    if (amount === value) return
    setSent(text)
    void onCommit(amount).then((saved) => {
      if (!saved) setSent(null)
    })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[13px] font-semibold text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-invalid={message ? true : undefined}
        onChange={(e) => {
          setText(e.target.value)
          setMessage(null)
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          commit()
        }}
        className="h-11 rounded-xl text-base font-bold"
      />
      {message && <p className="text-destructive text-sm">{message}</p>}
    </div>
  )
}
