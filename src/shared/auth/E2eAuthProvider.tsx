import type { ReactNode } from 'react'
import { AuthContext, type AuthContextValue } from './AuthContext'

/**
 * Always signed in as Erik. Only selected by App.tsx when VITE_E2E === 'true' (the Playwright build);
 * a production build must not contain it (the marker below is grepped for in dist).
 */
const value: AuthContextValue = {
  status: 'signedIn',
  user: { uid: 'e2e-erik', email: 'e2e@life-puzzle.invalid', displayName: 'Erik' },
  signIn: () => Promise.resolve(),
  signOut: () => Promise.resolve(),
  getIdToken: () => Promise.resolve('e2e'),
}

export function E2eAuthProvider({ children }: { children: ReactNode }) {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
