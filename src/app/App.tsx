import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { ApiProvider } from '@/shared/api/ApiProvider'
import { E2eAuthProvider } from '@/shared/auth/E2eAuthProvider'
import { FirebaseAuthProvider } from '@/shared/auth/FirebaseAuthProvider'
import { Toaster } from '@/shared/ui/sonner'
import { queryClient } from './queryClient'
import { appRoutes } from './router'

// Compile-time constant: Vite drops the unused branch (and the E2E provider) from normal builds.
const AuthProvider = import.meta.env.VITE_E2E === 'true' ? E2eAuthProvider : FirebaseAuthProvider

const router = createBrowserRouter(appRoutes)

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ApiProvider>
          <RouterProvider router={router} />
          <Toaster />
        </ApiProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
