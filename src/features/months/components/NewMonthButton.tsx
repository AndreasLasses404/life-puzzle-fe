interface Props {
  onClick: () => void
  pending: boolean
}

/** Navy pill button in the month header that creates latest + 1 as a copy. */
export function NewMonthButton({ onClick, pending }: Props) {
  return (
    <button
      type="button"
      disabled={pending}
      onClick={onClick}
      className="h-12 shrink-0 rounded-[14px] bg-[#2B4A8B] px-4 text-sm font-bold whitespace-nowrap text-white hover:bg-[#2B4A8B]/90 disabled:opacity-60"
    >
      + Ny månad
    </button>
  )
}
