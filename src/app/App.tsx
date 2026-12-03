import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { ApiProvider } from '@/shared/api/ApiProvider'
import { FirebaseAuthProvider } from '@/shared/auth/FirebaseAuthProvider'
import { Toaster } from '@/shared/ui/sonner'
import { queryClient } from './queryClient'
import { appRoutes } from './router'

const router = createBrowserRouter(appRoutes)

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <FirebaseAuthProvider>
        <ApiProvider>
          <RouterProvider router={router} />
          <Toaster />
        </ApiProvider>
      </FirebaseAuthProvider>
    </QueryClientProvider>
  )
}
