// Push notifications for native (Expo Go / app-store) builds aren't wired up yet -- the app is
// used as an installed web app, see notifications.web.ts. These stubs keep the API identical.

export type PushStatus = 'unsupported' | 'needs-install' | 'not-configured' | 'off' | 'blocked' | 'on'

export async function getPushStatus(_uid: string): Promise<PushStatus> {
  return 'unsupported'
}

export async function enablePush(_uid: string): Promise<PushStatus> {
  return 'unsupported'
}

export async function refreshPushToken(_uid: string): Promise<void> {}

export async function disablePush(_uid: string): Promise<void> {}

export function setYourTurnCount(_count: number): void {}

export function isIosBrowser(): boolean {
  return false
}
