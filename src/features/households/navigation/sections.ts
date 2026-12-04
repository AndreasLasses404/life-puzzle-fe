import type { ComponentType } from 'react'
import { ShoppingCart, Wallet, type LucideProps } from 'lucide-react'
import { GroceryListsNav } from '@/features/grocery-lists/components/GroceryListsNav'
import { MonthSidebarList } from '@/features/months/components/MonthSidebarList'
import { paths } from '@/shared/routes/paths'

export interface HouseholdSection {
  label: string
  icon: ComponentType<LucideProps>
  /** Section root; the section is active for every URL below it. */
  to: (householdId: string) => string
  /** Section-specific navigation, shown under the entry while the section is active. */
  SubNav?: ComponentType<{ householdId: string }>
}

/** Top-level sections of a household, in menu order. Add new sections (Skafferi) here. */
export const householdSections: readonly HouseholdSection[] = [
  { label: 'Ekonomi', icon: Wallet, to: paths.economy, SubNav: MonthSidebarList },
  { label: 'Inköpslista', icon: ShoppingCart, to: paths.groceryLists, SubNav: GroceryListsNav },
]
