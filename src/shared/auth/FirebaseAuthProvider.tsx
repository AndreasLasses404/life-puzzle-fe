import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { AuthContext, type AuthContextValue, type AuthUser } from './AuthContext'
import { isInstalledApp } from '@/shared/pwa/isInstalledApp'
import { getFirebaseAuth } from './firebase'

type AuthState = Pick<AuthContextValue, 'status' | 'user'>

const IGNORED_SIGN_IN_ERRORS = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
])

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : undefined
}

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null })

  useEffect(
    () =>
      onAuthStateChanged(getFirebaseAuth(), (firebaseUser) => {
        if (!firebaseUser) return setState({ status: 'signedOut', user: null })
        const user: AuthUser = {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
        }
        setState({ status: 'signedIn', user })
      }),
    [],
  )

  const signIn = useCallback(async () => {
    const auth = getFirebaseAuth()
    const provider = new GoogleAuthProvider()
    // Popups are unreliable in an app opened from the home screen (notably iOS), so redirect there.
    if (isInstalledApp()) return signInWithRedirect(auth, provider)
    try {
      await signInWithPopup(auth, provider)
    } catch (error) {
      const code = errorCode(error)
      if (code === 'auth/popup-blocked') return signInWithRedirect(auth, provider)
      if (code && IGNORED_SIGN_IN_ERRORS.has(code)) return
      throw error
    }
  }, [])

  const signOut = useCallback(() => firebaseSignOut(getFirebaseAuth()), [])

  const getIdToken = useCallback(
    async () => (await getFirebaseAuth().currentUser?.getIdToken()) ?? null,
    [],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, signIn, signOut, getIdToken }),
    [state, signIn, signOut, getIdToken],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
