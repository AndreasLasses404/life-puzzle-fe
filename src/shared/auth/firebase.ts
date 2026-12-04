import { getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { env } from '@/shared/config/env'

function getFirebaseApp(): FirebaseApp {
  return getApps()[0] ?? initializeApp(env.firebase)
}

export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp())
}
