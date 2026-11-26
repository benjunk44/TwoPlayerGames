import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { enablePush, getPushStatus, refreshPushToken, type PushStatus } from '../lib/notifications'
import { colors } from '../lib/theme'

/** Offers to turn on "your turn" notifications, or explains what's needed first. */
export default function PushCard({ uid }: { uid: string }) {
  const [status, setStatus] = useState<PushStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getPushStatus(uid).then((s) => {
      setStatus(s)
      if (s === 'on') refreshPushToken(uid)
    })
  }, [uid])

  async function turnOn() {
    setBusy(true)
    setError(null)
    try {
      setStatus(await enablePush(uid))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!status || status === 'on' || status === 'unsupported' || status === 'not-configured') return null

  return (
    <View style={styles.card}>
      <Text style={styles.title}>🔔 Get “your turn” alerts</Text>
      {status === 'needs-install' && (
        <Text style={styles.body}>
          On iPhone, first add this app to your Home Screen: tap the Share button in Safari, then “Add to Home Screen”.
          Open it from there and this button will appear.
        </Text>
      )}
      {status === 'blocked' && (
        <Text style={styles.body}>Notifications are blocked for this app. Turn them on in your phone's Settings, then reopen the app.</Text>
      )}
      {status === 'off' && (
        <>
          <Text style={styles.body}>Get a notification on this phone when it's your move.</Text>
          <Pressable style={styles.button} onPress={turnOn} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Turn on notifications</Text>}
          </Pressable>
        </>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.accentSoft, borderRadius: 14, padding: 14, gap: 8 },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, color: colors.text, lineHeight: 20 },
  button: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700' },
  error: { color: colors.danger, fontSize: 13 },
})
