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

export type SectionKey = 'economy' | 'groceries' | 'schedule' | 'pantry'

export interface HouseholdSection {
  key: SectionKey
  label: string
  icon: ComponentType<LucideProps>
  /** Section root; the section is active for every URL below it. */
  to: (householdId: string) => string
  /**
   * Static line under the label in the features sheet. Shown while the section's live status
   * loads or fails to load, and matched by the sheet's search.
   */
  description: string
  tone: TileTone
}

/** Live sections of a household, in sheet order. Move an entry up from `comingSoonSections` when it ships. */
export const householdSections: readonly HouseholdSection[] = [
  {
    key: 'economy',
    label: 'Ekonomi',
    icon: Wallet,
    to: paths.economy,
    description: 'Månadens pengar och överföringar',
    tone: 'navy',
  },
  {
    key: 'groceries',
    label: 'Inköpslista',
    icon: ShoppingCart,
    to: paths.groceryLists,
    description: 'Det ni behöver handla',
    tone: 'gold',
  },
  {
    key: 'schedule',
    label: 'Schema',
    icon: CalendarDays,
    to: paths.schedule,
    description: 'Vad som händer i veckan',
    tone: 'blue',
  },
  {
    key: 'pantry',
    label: 'Skafferi',
    icon: Package,
    to: paths.pantry,
    description: 'Vad ni har hemma',
    tone: 'rose',
  },
]

/** Announced in the features sheet, not yet reachable. */
export const comingSoonSections: readonly { label: string; icon: ComponentType<LucideProps> }[] = [
  { label: 'Matsedel', icon: CookingPot },
  { label: 'Sysslor', icon: Check },
]
