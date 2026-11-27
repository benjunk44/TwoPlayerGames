import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import TextField from '../src/components/TextField'
import { GAMES, isGameKind } from '../src/games'
import { SIZES } from '../src/games/go/engine'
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
  const [goSize, setGoSize] = useState<number>(9)
  const [rounds, setRounds] = useState<number>(3)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function start() {
    setBusy(true)
    setError(null)
    try {
      const options = kind === 'go' ? { size: goSize } : kind === 'highland' ? { rounds } : undefined
      const id = online
        ? await createOnlineGame(user!, kind, options)
        : await createLocalGame([p1.trim() || 'Player 1', p2.trim() || 'Player 2'], kind, options)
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
      {kind === 'go' && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Board size</Text>
          <View style={styles.sizes}>
            {SIZES.map((n) => (
              <Pressable key={n} onPress={() => setGoSize(n)} style={[styles.size, goSize === n && styles.sizeOn]}>
                <Text style={[styles.sizeText, goSize === n && { color: '#fff' }]}>
                  {n}×{n}
                </Text>
                <Text style={[styles.sizeSub, goSize === n && { color: '#fff' }]}>
                  {n === 9 ? 'Beginner · quick' : n === 13 ? 'Medium' : 'Full size'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {kind === 'highland' && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Game length</Text>
          <View style={styles.sizes}>
            {[3, 1].map((n) => (
              <Pressable key={n} onPress={() => setRounds(n)} style={[styles.size, rounds === n && styles.sizeOn]}>
                <Text style={[styles.sizeText, rounds === n && { color: '#fff' }]}>{n === 3 ? '3 rounds' : '1 round'}</Text>
                <Text style={[styles.sizeSub, rounds === n && { color: '#fff' }]}>{n === 3 ? 'Full game · scores add up' : 'Quick game'}</Text>
              </Pressable>
            ))}
          </View>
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
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  sizes: { flexDirection: 'row', gap: 8 },
  size: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  sizeOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  sizeText: { fontSize: 17, fontWeight: '800', color: colors.text },
  sizeSub: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
})
