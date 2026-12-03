import { Navigate, type RouteObject } from 'react-router-dom'
import { SignInPage } from '@/features/auth/SignInPage'
import { CreateHouseholdPage } from '@/features/households/CreateHouseholdPage'
import { HomeRedirect } from '@/features/households/HomeRedirect'
import { HouseholdLayout } from '@/features/households/HouseholdLayout'
import { SettingsPage } from '@/features/households/SettingsPage'
import { MonthPage } from '@/features/months/MonthPage'
import { RequireAuth } from './RequireAuth'

export const appRoutes: RouteObject[] = [
  { path: '/logga-in', element: <SignInPage /> },
  {
    element: <RequireAuth />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: '/nytt-hushall', element: <CreateHouseholdPage /> },
      {
        path: '/hushall/:householdId',
        element: <HouseholdLayout />,
        children: [
          { path: 'manad/:yearMonth', element: <MonthPage /> },
          { path: 'installningar', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]
