import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type AuthContextValue } from '@/shared/auth/AuthContext'
import { defaultUser } from './defaultUser'

/** Stateful fake: signIn/signOut call the overrides (if any), then update the status. */
export function FakeAuthProvider({
  overrides,
  children,
}: {
  overrides: Partial<AuthContextValue>
  children: ReactNode
}) {
  const initialStatus = overrides.status ?? 'signedIn'
  const [state, setState] = useState<Pick<AuthContextValue, 'status' | 'user'>>({
    status: initialStatus,
    user: overrides.user ?? (initialStatus === 'signedIn' ? defaultUser : null),
  })
  const { signIn: onSignIn, signOut: onSignOut, getIdToken: onGetIdToken } = overrides

  const signIn = useCallback(async () => {
    await onSignIn?.()
    setState({ status: 'signedIn', user: defaultUser })
  }, [onSignIn])
  const signOut = useCallback(async () => {
    await onSignOut?.()
    setState({ status: 'signedOut', user: null })
  }, [onSignOut])
  const getIdToken = useCallback(
    () => (onGetIdToken ? onGetIdToken() : Promise.resolve('test-token')),
    [onGetIdToken],
  )

  const value = useMemo(
    () => ({ ...state, signIn, signOut, getIdToken }),
    [state, signIn, signOut, getIdToken],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
