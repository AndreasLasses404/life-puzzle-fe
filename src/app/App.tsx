import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { HouseholdHubProvider } from '@/shared/realtime/HouseholdHubProvider'
import { createNoopHouseholdHub } from '@/shared/realtime/noopHouseholdHub'
import { ApiProvider } from '@/shared/api/ApiProvider'
import { E2eAuthProvider } from '@/shared/auth/E2eAuthProvider'
import { FirebaseAuthProvider } from '@/shared/auth/FirebaseAuthProvider'
import { Toaster } from '@/shared/ui/sonner'
import { queryClient } from './queryClient'
import { appRoutes } from './router'

// Compile-time constant: Vite drops the unused branch (and the E2E provider) from normal builds.
const isE2e = import.meta.env.VITE_E2E === 'true'
const AuthProvider = isE2e ? E2eAuthProvider : FirebaseAuthProvider
// The e2e build has no hub to talk to; undefined selects the real SignalR connection.
const createHouseholdHub = isE2e ? createNoopHouseholdHub : undefined

const router = createBrowserRouter(appRoutes)

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ApiProvider>
          <HouseholdHubProvider createConnection={createHouseholdHub}>
            <RouterProvider router={router} />
          </HouseholdHubProvider>
        </ApiProvider>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  )
}
