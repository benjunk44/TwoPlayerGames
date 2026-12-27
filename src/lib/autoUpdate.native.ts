// Native builds update through the app store / Expo updates, not this check.
export function startAutoUpdate(): () => void {
  return () => {}
}
