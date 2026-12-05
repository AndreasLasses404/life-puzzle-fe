import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useAuth } from './useAuth'
import { FirebaseAuthProvider } from './FirebaseAuthProvider'

const firebase = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
}))

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {},
  onAuthStateChanged: () => () => undefined,
  signOut: vi.fn(),
  ...firebase,
}))
vi.mock('./firebase', () => ({ getFirebaseAuth: () => ({}) }))

function SignInButton() {
  const { signIn } = useAuth()
  return <button onClick={() => void signIn()}>Logga in</button>
}

function setStandalone(standalone: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: standalone && query === '(display-mode: standalone)',
        media: query,
      }) as MediaQueryList,
  )
}

beforeEach(() => {
  firebase.signInWithPopup.mockResolvedValue(undefined)
  firebase.signInWithRedirect.mockResolvedValue(undefined)
})
afterEach(() => vi.restoreAllMocks())

async function signIn() {
  render(
    <FirebaseAuthProvider>
      <SignInButton />
    </FirebaseAuthProvider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Logga in' }))
}

test('signIn uses a popup in the browser', async () => {
  setStandalone(false)
  await signIn()
  expect(firebase.signInWithPopup).toHaveBeenCalledOnce()
  expect(firebase.signInWithRedirect).not.toHaveBeenCalled()
})

test('signIn redirects straight away in the installed app', async () => {
  setStandalone(true)
  await signIn()
  expect(firebase.signInWithRedirect).toHaveBeenCalledOnce()
  expect(firebase.signInWithPopup).not.toHaveBeenCalled()
})

test('signIn falls back to a redirect when the popup is blocked', async () => {
  setStandalone(false)
  firebase.signInWithPopup.mockRejectedValue({ code: 'auth/popup-blocked' })
  await signIn()
  expect(firebase.signInWithRedirect).toHaveBeenCalledOnce()
})
