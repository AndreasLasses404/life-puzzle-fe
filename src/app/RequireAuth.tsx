import { Loader2Icon } from 'lucide-react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/shared/auth/useAuth'

export function RequireAuth() {
  const { status } = useAuth()
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2Icon role="status" aria-label="Laddar" className="size-6 animate-spin" />
      </div>
    )
  }
  if (status === 'signedOut') return <Navigate to="/logga-in" replace />
  return <Outlet />
}
