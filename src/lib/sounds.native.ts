// Sound effects are only wired up for the installed web app (see sounds.web.ts).
export type SoundName = 'miss' | 'hit' | 'sunk'

export function playSound(_name: SoundName): void {}

export function isMuted(): boolean {
  return true
}

export function setMuted(_muted: boolean): void {}

export function preloadSounds(_names: SoundName[]): void {}
