import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { GroceryHubProvider } from '@/features/grocery-lists/realtime/GroceryHubProvider'
import { createNoopGroceryHub } from '@/features/grocery-lists/realtime/noopGroceryHub'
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
const createGroceryHub = isE2e ? createNoopGroceryHub : undefined

const router = createBrowserRouter(appRoutes)

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ApiProvider>
          <GroceryHubProvider createConnection={createGroceryHub}>
            <RouterProvider router={router} />
          </GroceryHubProvider>
        </ApiProvider>
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  )
}
