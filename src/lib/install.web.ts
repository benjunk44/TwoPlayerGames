// "Install the app" support for people who open the web link in a phone browser.
import { isIosBrowser } from './notifications'

export type InstallKind = 'none' | 'prompt' | 'ios' | 'android-manual'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const KEY = 'twoplayergames.installDismissed'
let deferred: BeforeInstallPromptEvent | null = null
let dismissedThisSession = false

if (typeof window !== 'undefined') {
  // Chrome on Android fires this when the app can be installed with one tap.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
  })
}

function isInstalled(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isPhoneOrTablet(): boolean {
  return navigator.maxTouchPoints > 0 && /Mobi|Android|iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)
}

export function installKind(): InstallKind {
  if (typeof window === 'undefined' || isInstalled() || !isPhoneOrTablet()) return 'none'
  if (deferred) return 'prompt'
  if (isIosBrowser()) return 'ios'
  return 'android-manual'
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  return outcome === 'accepted'
}

export function installDismissed(): boolean {
  if (dismissedThisSession) return true
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function dismissInstall(forever: boolean): void {
  dismissedThisSession = true
  if (forever) {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      // ignore
    }
  }
}
