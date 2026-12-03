// Native builds are already installed apps.
export type InstallKind = 'none' | 'prompt' | 'ios' | 'android-manual'

export function installKind(): InstallKind {
  return 'none'
}

export async function promptInstall(): Promise<boolean> {
  return false
}

export function installDismissed(): boolean {
  return true
}

export function dismissInstall(_forever: boolean): void {}
