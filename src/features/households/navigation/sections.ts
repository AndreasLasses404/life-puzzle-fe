import type { ComponentType } from 'react'
import {
  CalendarDays,
  Check,
  CookingPot,
  Package,
  ShoppingCart,
  Wallet,
  type LucideProps,
} from 'lucide-react'
import { paths } from '@/shared/routes/paths'

/** Colour pair of a section's icon tile in the features sheet. */
export type TileTone = 'navy' | 'blue' | 'gold' | 'rose'

export interface HouseholdSection {
  label: string
  icon: ComponentType<LucideProps>
  /** Section root; the section is active for every URL below it. */
  to: (householdId: string) => string
  /** One line under the label in the features sheet. */
  subtitle: string
  tone: TileTone
}

/** Live sections of a household, in sheet order. Move an entry up from `comingSoonSections` when it ships. */
export const householdSections: readonly HouseholdSection[] = [
  {
    label: 'Ekonomi',
    icon: Wallet,
    to: paths.economy,
    subtitle: 'Månadens pengar och överföringar',
    tone: 'navy',
  },
  {
    label: 'Inköpslista',
    icon: ShoppingCart,
    to: paths.groceryLists,
    subtitle: 'Det ni behöver handla',
    tone: 'gold',
  },
  {
    label: 'Schema',
    icon: CalendarDays,
    to: paths.schedule,
    subtitle: 'Vad som händer i veckan',
    tone: 'blue',
  },
  {
    label: 'Skafferi',
    icon: Package,
    to: paths.pantry,
    subtitle: 'Vad ni har hemma',
    tone: 'rose',
  },
]

/** Announced in the features sheet, not yet reachable. */
export const comingSoonSections: readonly { label: string; icon: ComponentType<LucideProps> }[] = [
  { label: 'Matsedel', icon: CookingPot },
  { label: 'Sysslor', icon: Check },
]
