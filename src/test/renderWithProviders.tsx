import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
  type RouteObject,
} from 'react-router-dom'
import { createQueryClient } from '@/app/queryClient'
import type { HouseholdHubFactory } from '@/shared/realtime/householdHubContext'
import { HouseholdHubProvider } from '@/shared/realtime/HouseholdHubProvider'
import { createNoopHouseholdHub } from '@/shared/realtime/noopHouseholdHub'
import { ApiProvider } from '@/shared/api/ApiProvider'
import type { AuthContextValue } from '@/shared/auth/AuthContext'
import { Toaster } from '@/shared/ui/sonner'
import { FakeAuthProvider } from './FakeAuthProvider'
import { API_BASE_URL } from './msw/fixtures'

export interface RenderOptions {
  auth?: Partial<AuthContextValue>
  route?: string
  routes?: RouteObject[]
  queryClient?: QueryClient
  /** Hub connections for the grocery lists; defaults to one that never pushes events. */
  hub?: HouseholdHubFactory
}

/** The app's providers (query client, auth, API, toaster) around `children`; also a `renderHook` wrapper. */
export function createProviders({
  auth = {},
  queryClient = createQueryClient({ queryRetry: 0 }),
  hub = createNoopHouseholdHub,
}: Pick<RenderOptions, 'auth' | 'queryClient' | 'hub'> = {}) {
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <FakeAuthProvider overrides={auth}>
          <ApiProvider baseUrl={API_BASE_URL}>
            <HouseholdHubProvider createConnection={hub}>{children}</HouseholdHubProvider>
          </ApiProvider>
          <Toaster />
        </FakeAuthProvider>
      </QueryClientProvider>
    )
  }
}

export function renderWithProviders(
  ui: ReactNode,
  { auth = {}, route = '/', routes, queryClient, hub }: RenderOptions = {},
): RenderResult {
  const Providers = createProviders({ auth, queryClient, hub })
  const content = routes ? (
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: [route] })} />
  ) : (
    <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
  )
  return render(<Providers>{content}</Providers>)
}
