// Short sound effects (Web Audio). Browsers only allow audio after the user has touched the page,
// so the audio context is unlocked on the first tap anywhere in the app.
export type SoundName = 'miss' | 'hit' | 'sunk' | 'click' | 'stone' | 'thud' | 'chime' | 'crown' | 'fanfare' | 'card'

const MUTE_KEY = 'twoplayergames.muted'
let ctx: AudioContext | null = null
const buffers = new Map<SoundName, Promise<AudioBuffer | null>>()

function context(): AudioContext | null {
  if (ctx) return ctx
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  return ctx
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = context()
    if (c && c.state === 'suspended') c.resume().catch(() => {})
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('touchend', unlock)
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('touchend', unlock)
}

function load(name: SoundName): Promise<AudioBuffer | null> {
  let p = buffers.get(name)
  if (!p) {
    p = fetch(`/sounds/${name}.wav`)
      .then((r) => r.arrayBuffer())
      .then((data) => context()!.decodeAudioData(data))
      .catch(() => null)
    buffers.set(name, p)
  }
  return p
}

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    // ignore
  }
}

export function playSound(name: SoundName): void {
  if (isMuted()) return
  const c = context()
  if (!c) return
  if (c.state === 'suspended') c.resume().catch(() => {})
  void load(name).then((buffer) => {
    if (!buffer) return
    const source = c.createBufferSource()
    source.buffer = buffer
    const gain = c.createGain()
    gain.gain.value = 0.8
    source.connect(gain).connect(c.destination)
    source.start()
  })
}

/** Fetch and decode the sounds ahead of time so the first one plays instantly. */
export function preloadSounds(names: SoundName[]): void {
  if (context()) names.forEach((n) => void load(n))
}
