import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { dismissInstall, installDismissed, installKind, promptInstall, type InstallKind } from '../lib/install'
import { colors } from '../lib/theme'

/** Offers to install the app when it's opened from a link in a phone browser. */
export default function InstallPrompt() {
  const [kind, setKind] = useState<InstallKind>('none')

  useEffect(() => {
    // Wait a moment so Chrome's install event has a chance to arrive.
    const t = setTimeout(() => {
      if (!installDismissed()) setKind(installKind())
    }, 1500)
    return () => clearTimeout(t)
  }, [])

  if (kind === 'none') return null
  const close = (forever: boolean) => {
    dismissInstall(forever)
    setKind('none')
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(false)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.icon}>📲</Text>
          <Text style={styles.title}>Get the app</Text>
          <Text style={styles.body}>Install Two Player Games on your home screen — it opens full screen like a regular app.</Text>
          {kind === 'ios' && (
            <View style={styles.steps}>
              <Text style={styles.step}>1. Tap the Share button (□↑) at the bottom of Safari.</Text>
              <Text style={styles.step}>2. Scroll down and tap “Add to Home Screen”.</Text>
              <Text style={styles.step}>3. Tap Add, then open the app from its new icon.</Text>
            </View>
          )}
          {kind === 'android-manual' && (
            <View style={styles.steps}>
              <Text style={styles.step}>1. Tap the ⋮ menu at the top right of Chrome.</Text>
              <Text style={styles.step}>2. Tap “Install app” (or “Add to Home screen”).</Text>
              <Text style={styles.step}>3. Open the app from its new icon.</Text>
            </View>
          )}
          {kind === 'prompt' && (
            <Pressable
              style={styles.primary}
              onPress={async () => {
                await promptInstall().catch(() => false)
                close(false)
              }}
            >
              <Text style={styles.primaryText}>Install</Text>
            </Pressable>
          )}
          <View style={styles.row}>
            <Pressable onPress={() => close(true)}>
              <Text style={styles.link}>Don't show again</Text>
            </Pressable>
            <Pressable onPress={() => close(false)}>
              <Text style={[styles.link, { color: colors.accent, fontWeight: '700' }]}>{kind === 'prompt' ? 'Not now' : 'OK'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 20, gap: 10, width: '100%', maxWidth: 380 },
  icon: { fontSize: 36, textAlign: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  body: { fontSize: 15, color: colors.text, textAlign: 'center', lineHeight: 21 },
  steps: { backgroundColor: colors.accentSoft, borderRadius: 12, padding: 12, gap: 6 },
  step: { fontSize: 14, color: colors.text, lineHeight: 20 },
  primary: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  link: { color: colors.textMuted, fontSize: 14, padding: 6 },
})
