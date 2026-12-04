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
}

/** The app's providers (query client, auth, API, toaster) around `children`; also a `renderHook` wrapper. */
export function createProviders({
  auth = {},
  queryClient = createQueryClient({ queryRetry: 0 }),
}: Pick<RenderOptions, 'auth' | 'queryClient'> = {}) {
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <FakeAuthProvider overrides={auth}>
          <ApiProvider baseUrl={API_BASE_URL}>{children}</ApiProvider>
          <Toaster />
        </FakeAuthProvider>
      </QueryClientProvider>
    )
  }
}

export function renderWithProviders(
  ui: ReactNode,
  { auth = {}, route = '/', routes, queryClient }: RenderOptions = {},
): RenderResult {
  const Providers = createProviders({ auth, queryClient })
  const content = routes ? (
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: [route] })} />
  ) : (
    <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
  )
  return render(<Providers>{content}</Providers>)
}
