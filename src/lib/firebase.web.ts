import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { initializeFirestore, getFirestore, type Firestore } from 'firebase/firestore'
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig'

export const app: FirebaseApp | null = isFirebaseConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig)
  : null

export const auth: Auth | null = app ? getAuth(app) : null

// Firestore's default WebChannel transport is a persistent streaming connection that some
// proxies/firewalls silently hang on (no response, no error, request just never resolves) --
// and because there's no error signal, auto-detection can't fall back either. Forcing
// long-polling trades a little realtime latency for working everywhere, which is the right
// tradeoff for this app (no feature here needs sub-second sync).
export const db: Firestore | null = app ? initFirestore(app) : null

function initFirestore(app: FirebaseApp): Firestore {
  try {
    return initializeFirestore(app, { experimentalForceLongPolling: true })
  } catch {
    // Already initialized (e.g. Fast Refresh in dev) — reuse the existing instance.
    return getFirestore(app)
  }
}
