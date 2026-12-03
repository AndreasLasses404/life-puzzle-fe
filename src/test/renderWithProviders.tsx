import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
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
}

export function renderWithProviders(
  ui: ReactNode,
  { auth = {}, route = '/', routes }: RenderOptions = {},
): RenderResult {
  const queryClient = createQueryClient({ queryRetry: 0 })
  const content = routes ? (
    <RouterProvider router={createMemoryRouter(routes, { initialEntries: [route] })} />
  ) : (
    <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
  )
  return render(
    <QueryClientProvider client={queryClient}>
      <FakeAuthProvider overrides={auth}>
        <ApiProvider baseUrl={API_BASE_URL}>{content}</ApiProvider>
        <Toaster />
      </FakeAuthProvider>
    </QueryClientProvider>,
  )
}
