import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import TextField from '../src/components/TextField'
import { useAuth } from '../src/lib/AuthContext'
import { createOnlineGame } from '../src/lib/games'
import { createLocalGame } from '../src/lib/localGames'
import { colors } from '../src/lib/theme'

export default function NewGame() {
  const { mode } = useLocalSearchParams<{ mode?: string }>()
  const online = mode === 'online'
  const { user } = useAuth()
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start() {
    setBusy(true)
    setError(null)
    try {
      const id = online
        ? await createOnlineGame(user!)
        : await createLocalGame([p1.trim() || 'Player 1', p2.trim() || 'Player 2'])
      router.replace(`/game/${id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Screen title={online ? 'New online game' : 'Play on this phone'} back>
      <View style={styles.card}>
        <Text style={styles.gameName}>Tile Words</Text>
        <Text style={styles.gameDesc}>
          Build crossing words from 7 letter tiles. Bonus squares multiply letters and words; use all 7 tiles in one turn
          for +50.
        </Text>
      </View>
      <View style={[styles.card, styles.disabledCard]}>
        <Text style={styles.gameName}>Checkers</Text>
        <Text style={styles.gameDesc}>Coming next.</Text>
      </View>

      {online ? (
        <Text style={styles.note}>You'll get a 6-letter invite code to send your opponent.</Text>
      ) : (
        <View style={{ gap: 12 }}>
          <TextField label="Player 1" value={p1} onChangeText={setP1} placeholder="Player 1" autoCapitalize="words" />
          <TextField label="Player 2" value={p2} onChangeText={setP2} placeholder="Player 2" autoCapitalize="words" />
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      <Button label={busy ? 'Starting…' : 'Start Tile Words'} onPress={start} disabled={busy || (online && !user)} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: 16, gap: 6, borderWidth: 2, borderColor: colors.accent },
  disabledCard: { borderColor: colors.border, opacity: 0.6 },
  gameName: { fontSize: 18, fontWeight: '800', color: colors.text },
  gameDesc: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  note: { color: colors.textMuted, fontSize: 14 },
  error: { color: colors.danger },
})
