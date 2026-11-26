// "Your turn" push notifications for the installed web app, via Firebase Cloud Messaging.
// A Cloud Function (functions/index.js) sends the pushes; this file just registers the device.
import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import { arrayRemove, arrayUnion, doc, setDoc } from 'firebase/firestore'
import { app, db } from './firebase'
import { firebaseConfig } from './firebaseConfig'

export type PushStatus = 'unsupported' | 'needs-install' | 'not-configured' | 'off' | 'blocked' | 'on'

const VAPID_KEY = process.env.EXPO_PUBLIC_FIREBASE_VAPID_KEY
const TOKEN_KEY = 'twoplayergames.pushToken'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function isIosBrowser(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

function isInstalled(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export async function getPushStatus(uid: string): Promise<PushStatus> {
  if (!app || !db || !VAPID_KEY) return 'not-configured'
  // iPhone only allows web push for apps added to the Home Screen.
  if (isIosBrowser() && !isInstalled()) return 'needs-install'
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported().catch(() => false)))
    return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission === 'granted' && storage()?.getItem(TOKEN_KEY + ':' + uid)) return 'on'
  return 'off'
}

async function registerToken(uid: string): Promise<void> {
  const params = new URLSearchParams({
    apiKey: firebaseConfig.apiKey ?? '',
    projectId: firebaseConfig.projectId ?? '',
    messagingSenderId: firebaseConfig.messagingSenderId ?? '',
    appId: firebaseConfig.appId ?? '',
  })
  const registration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params}`)
  await navigator.serviceWorker.ready
  const token = await getToken(getMessaging(app!), { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
  if (!token) throw new Error("Couldn't get a notification token from the browser.")
  const previous = storage()?.getItem(TOKEN_KEY + ':' + uid)
  await setDoc(
    doc(db!, 'users', uid),
    { fcmTokens: arrayUnion(token) },
    { merge: true },
  )
  if (previous && previous !== token) {
    await setDoc(doc(db!, 'users', uid), { fcmTokens: arrayRemove(previous) }, { merge: true })
  }
  storage()?.setItem(TOKEN_KEY + ':' + uid, token)
}

/** Asks permission (must be called from a tap) and registers this device for pushes. */
export async function enablePush(uid: string): Promise<PushStatus> {
  const status = await getPushStatus(uid)
  if (status !== 'off' && status !== 'on') return status
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  await registerToken(uid)
  return 'on'
}

/** Tokens can rotate; re-register quietly on launch when permission was already given. */
export async function refreshPushToken(uid: string): Promise<void> {
  if ((await getPushStatus(uid)) !== 'on') return
  await registerToken(uid).catch(() => {})
}

/** Stop pushes to this device for this account (called on sign-out). */
export async function disablePush(uid: string): Promise<void> {
  const token = storage()?.getItem(TOKEN_KEY + ':' + uid)
  if (!token || !db) return
  await setDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(token) }, { merge: true }).catch(() => {})
  storage()?.removeItem(TOKEN_KEY + ':' + uid)
}

/** Shows the number of games waiting on you in the tab title and on the app icon. */
export function setYourTurnCount(count: number): void {
  document.title = count > 0 ? `(${count}) Two Player Games` : 'Two Player Games'
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  if (count > 0) nav.setAppBadge?.(count).catch(() => {})
  else nav.clearAppBadge?.().catch(() => {})
}
