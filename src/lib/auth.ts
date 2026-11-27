import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
} from 'firebase/auth'
import { auth } from './firebase'

function requireAuth(): Auth {
  if (!auth) throw new Error("Sign-in isn't set up yet — Firebase hasn't been configured.")
  return auth
}

export async function signUp(name: string, email: string, password: string): Promise<void> {
  const credential = await createUserWithEmailAndPassword(requireAuth(), email.trim(), password)
  await updateProfile(credential.user, { displayName: name.trim() })
  // Refresh so the display name is visible on the current user object immediately.
  await credential.user.reload()
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(requireAuth(), email.trim(), password)
}

export async function signOutUser(): Promise<void> {
  await signOut(requireAuth())
}

export function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string }).code ?? ''
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'Incorrect email or password.'
  if (code.includes('email-already-in-use')) return 'That email already has an account — sign in instead.'
  if (code.includes('weak-password')) return 'Password must be at least 6 characters.'
  if (code.includes('invalid-email')) return "That email address doesn't look right."
  if (code.includes('network-request-failed'))
    return "Couldn't reach the sign-in server. Check your connection — a VPN or ad blocker can block it."
  if (code.includes('too-many-requests')) return 'Too many attempts — wait a minute and try again.'
  if (code.includes('operation-not-allowed')) return 'Email sign-in is turned off in the Firebase console (Authentication → Sign-in method).'
  return (e as Error).message || 'Something went wrong.'
}
