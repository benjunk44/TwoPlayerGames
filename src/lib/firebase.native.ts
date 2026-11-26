import AsyncStorage from '@react-native-async-storage/async-storage'
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
// The `firebase/auth` convenience package doesn't re-export getReactNativePersistence in
// this SDK version — import straight from `@firebase/auth`, whose package.json "react-native"
// export condition is what actually ships the AsyncStorage-backed persistence helper (Metro
// resolves that condition at bundle time; tsc's default resolution only sees the node/default
// condition, which is why the named import below needs a type-check suppression).
import { initializeAuth, getAuth, type Auth } from '@firebase/auth'
// @ts-expect-error -- getReactNativePersistence exists in the RN build but isn't in the root type defs
import { getReactNativePersistence } from '@firebase/auth'
import { initializeFirestore, getFirestore, type Firestore } from 'firebase/firestore'
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig'

export const app: FirebaseApp | null = isFirebaseConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(firebaseConfig)
  : null

// initializeAuth may only be called once per app; reuse the existing instance on fast refresh.
export const auth: Auth | null = app
  ? (() => {
      try {
        return initializeAuth(app, {
          persistence: getReactNativePersistence(AsyncStorage),
        })
      } catch {
        return getAuth(app)
      }
    })()
  : null

// See firebase.web.ts for why long-polling is forced here (proxy/firewall compatibility).
export const db: Firestore | null = app ? initFirestore(app) : null

function initFirestore(app: FirebaseApp): Firestore {
  try {
    return initializeFirestore(app, { experimentalForceLongPolling: true })
  } catch {
    return getFirestore(app)
  }
}
