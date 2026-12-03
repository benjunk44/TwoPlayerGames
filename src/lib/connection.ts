// Keeping the live database connection healthy. On phones, the streaming connection can silently
// stall (e.g. after the app has been in the background), so updates stop arriving and reads hang.
// Turning the Firestore network off and on again opens a fresh connection.
import { disableNetwork, enableNetwork } from 'firebase/firestore'
import { db } from './firebase'

let resetting: Promise<void> | null = null

export function resetConnection(): Promise<void> {
  if (!db) return Promise.resolve()
  if (!resetting) {
    const firestore = db
    resetting = disableNetwork(firestore)
      .then(() => enableNetwork(firestore))
      .finally(() => {
        resetting = null
      })
  }
  return resetting
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

/** Reconnect whenever the app comes back to the foreground (web / installed app). */
export function reconnectOnResume(): () => void {
  if (typeof document === 'undefined') return () => {}
  let hiddenAt = 0
  const onChange = () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now()
    else if (hiddenAt && Date.now() - hiddenAt > 5000) void resetConnection()
  }
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/** Last resort: reload the whole app (web only). */
export function hardReload(): boolean {
  if (typeof window === 'undefined' || !window.location) return false
  window.location.reload()
  return true
}
