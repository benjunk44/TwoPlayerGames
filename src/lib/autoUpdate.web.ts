// Keeps installed copies of the web app up to date. A phone that leaves the app open in the
// background keeps running old code, and each phone applies its own moves with its own rules, so
// an old copy can score a move by outdated rules. When the app starts, comes back to the
// foreground, or every few minutes while open, compare this copy's bundle with the deployed one
// (dist/version.json, written at build time) and reload if a newer version is out.

const CHECK_EVERY_MS = 5 * 60 * 1000
const RELOADED_KEY = 'twoplayergames.reloadedFor'

function runningEntry(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[src*="/_expo/static/js/web/"]')
  return script?.getAttribute('src') ?? null
}

async function check(): Promise<void> {
  const running = runningEntry()
  if (!running) return // dev server: nothing to compare
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const { entry } = (await res.json()) as { entry?: string }
    if (!entry || entry === running) return
    // Reload once per new version, so a stale cache can't cause a reload loop.
    let already: string | null = null
    try {
      already = sessionStorage.getItem(RELOADED_KEY)
      sessionStorage.setItem(RELOADED_KEY, entry)
    } catch {
      // storage blocked: still reload
    }
    if (already === entry) return
    window.location.reload()
  } catch {
    // offline or blocked: try again later
  }
}

export function startAutoUpdate(): () => void {
  if (typeof document === 'undefined') return () => {}
  const onVisible = () => {
    if (document.visibilityState === 'visible') void check()
  }
  void check()
  document.addEventListener('visibilitychange', onVisible)
  const timer = setInterval(() => {
    if (document.visibilityState === 'visible') void check()
  }, CHECK_EVERY_MS)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    clearInterval(timer)
  }
}
