import { Navigate, type RouteObject } from 'react-router-dom'
import { SignInPage } from '@/features/auth/SignInPage'
import { CreateHouseholdPage } from '@/features/households/CreateHouseholdPage'
import { HomeRedirect } from '@/features/households/HomeRedirect'
import { HouseholdLayout } from '@/features/households/HouseholdLayout'
import { SettingsPage } from '@/features/households/SettingsPage'
import { HomePage } from '@/features/home/HomePage'
import { GroceryListsHome } from '@/features/grocery-lists/GroceryListsHome'
import { GroceryListsLayout } from '@/features/grocery-lists/GroceryListsLayout'
import { GroceryListPage } from '@/features/grocery-lists/GroceryListPage'
import { PantryPage } from '@/features/pantry/PantryPage'
import { CurrentMonthRedirect } from '@/features/months/CurrentMonthRedirect'
import { MonthPage } from '@/features/months/MonthPage'
import { SchedulePage } from '@/features/schedule/SchedulePage'
import { LegacyMonthRedirect } from './LegacyMonthRedirect'
import { RequireAuth } from './RequireAuth'
import { RootError } from './RootError'

export const appRoutes: RouteObject[] = [
  { path: '/logga-in', element: <SignInPage />, errorElement: <RootError /> },
  {
    element: <RequireAuth />,
    errorElement: <RootError />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: '/nytt-hushall', element: <CreateHouseholdPage /> },
      {
        path: '/hushall/:householdId',
        element: <HouseholdLayout />,
        children: [
          { index: true, element: <HomePage /> },
          {
            path: 'ekonomi',
            children: [
              { index: true, element: <CurrentMonthRedirect /> },
              { path: 'manad/:yearMonth', element: <MonthPage /> },
            ],
          },
          { path: 'manad/:yearMonth', element: <LegacyMonthRedirect /> },
          {
            path: 'inkopslistor',
            element: <GroceryListsLayout />,
            children: [
              { index: true, element: <GroceryListsHome /> },
              { path: ':listId', element: <GroceryListPage /> },
            ],
          },
          { path: 'schema', element: <SchedulePage /> },
          { path: 'skafferi', element: <PantryPage /> },
          { path: 'installningar', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]
