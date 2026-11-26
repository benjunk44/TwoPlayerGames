import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import TextField from '../src/components/TextField'
import { GAMES, isGameKind } from '../src/games'
import { useAuth } from '../src/lib/AuthContext'
import { createOnlineGame } from '../src/lib/games'
import { createLocalGame } from '../src/lib/localGames'
import { colors } from '../src/lib/theme'

export default function NewGame() {
  const params = useLocalSearchParams<{ mode?: string; kind?: string }>()
  const kind = isGameKind(params.kind) ? params.kind : 'word'
  const online = params.mode === 'online'
  const info = GAMES[kind]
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
        ? await createOnlineGame(user!, kind)
        : await createLocalGame([p1.trim() || 'Player 1', p2.trim() || 'Player 2'], kind)
      router.replace(`/game/${id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Screen title={`New ${info.name} game`} back>
      {online ? (
        <Text style={styles.note}>
          You'll get a 6-letter invite code to send your opponent. Who goes first is a coin flip.
        </Text>
      ) : (
        <View style={{ gap: 12 }}>
          <Text style={styles.note}>Pass the phone back and forth. Who goes first is a coin flip.</Text>
          <TextField label="Player 1" value={p1} onChangeText={setP1} placeholder="Player 1" autoCapitalize="words" />
          <TextField label="Player 2" value={p2} onChangeText={setP2} placeholder="Player 2" autoCapitalize="words" />
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      <Button label={busy ? 'Starting…' : `Start ${info.name}`} onPress={start} disabled={busy || (online && !user)} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  note: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  error: { color: colors.danger },
})
