import { createContext } from 'react'

export type AuthUser = { uid: string; email: string | null; displayName: string | null }

export type AuthContextValue = {
  status: 'loading' | 'signedOut' | 'signedIn'
  user: AuthUser | null
  signIn(): Promise<void>
  signOut(): Promise<void>
  getIdToken(): Promise<string | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
