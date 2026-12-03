import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Button } from '@/shared/ui/button'
import { useAuth } from '@/shared/auth/useAuth'

export function SignInPage() {
  const { status, signIn } = useAuth()
  const [failed, setFailed] = useState(false)

  if (status === 'signedIn') return <Navigate to="/" replace />

  async function handleSignIn() {
    setFailed(false)
    try {
      await signIn()
    } catch {
      setFailed(true)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-3xl font-semibold">Livspusslet</h1>
      <Button onClick={() => void handleSignIn()} disabled={status === 'loading'}>
        Logga in med Google
      </Button>
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          Inloggningen misslyckades. Försök igen.
        </p>
      )}
    </main>
  )
}
