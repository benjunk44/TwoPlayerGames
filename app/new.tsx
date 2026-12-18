import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import TextField from '../src/components/TextField'
import { GAMES, isGameKind } from '../src/games'
import { SIZES } from '../src/games/go/engine'
import { useAuth } from '../src/lib/AuthContext'
import { createInviteGame, createOnlineGame } from '../src/lib/games'
import { useFriends } from '../src/lib/useFriends'
import { useMyGames } from '../src/lib/useGames'
import { createComputerGame, createLocalGame } from '../src/lib/localGames'
import { AI_LEVELS, type AiLevel } from '../src/games/checkers/ai'
import { colors } from '../src/lib/theme'
import { PAGE_INFO } from '../src/lib/pageInfo'

export default function NewGame() {
  const params = useLocalSearchParams<{ mode?: string; kind?: string }>()
  const kind = isGameKind(params.kind) ? params.kind : 'word'
  const online = params.mode === 'online'
  const computer = params.mode === 'computer'
  const info = GAMES[kind]
  const { user } = useAuth()
  const [p1, setP1] = useState('')
  const [p2, setP2] = useState('')
  const [goSize, setGoSize] = useState<number>(9)
  const [rounds, setRounds] = useState<number>(3)
  const [level, setLevel] = useState<AiLevel>(3)
  const [rules, setRules] = useState<'traditional' | 'callie'>('traditional')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [quick, setQuick] = useState(false)
  const options = () =>
    kind === 'go' ? { size: goSize } : kind === 'highland' ? { rounds, rules } : kind === 'caljo' ? { quick } : undefined
  const { games } = useMyGames()
  const { friends } = useFriends(games)

  async function invite(friend: { uid: string; name: string }) {
    setBusy(true)
    setError(null)
    try {
      const id = await createInviteGame(user!, kind, friend, options())
      router.replace(`/game/${id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function start() {
    setBusy(true)
    setError(null)
    try {
      const options_ = options()
      if (computer) {
        const id = await createComputerGame(p1.trim(), kind, level)
        router.replace(`/game/${id}`)
        return
      }
      const id = online
        ? await createOnlineGame(user!, kind, options_)
        : await createLocalGame([p1.trim() || 'Player 1', p2.trim() || 'Player 2'], kind, options_)
      router.replace(`/game/${id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Screen title={computer ? `${info.name} vs computer` : `New ${info.name} game`} back info={online ? PAGE_INFO.newOnline : computer ? PAGE_INFO.computer : PAGE_INFO.newLocal}>
      {online ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.note}>Who goes first is a coin flip. Invite a friend below, or get a code to send.</Text>
        </View>
      ) : computer ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.note}>You play Red against the computer. Who goes first is a coin flip.</Text>
          <TextField label="Your name (optional)" value={p1} onChangeText={setP1} placeholder="You" autoCapitalize="words" />
          <Text style={styles.label}>Difficulty</Text>
          {([1, 2, 3, 4, 5] as AiLevel[]).map((n) => (
            <Pressable key={n} onPress={() => setLevel(n)} style={[styles.levelRow, level === n && styles.sizeOn]} accessibilityLabel={`level ${n}`}>
              <Text style={[styles.levelNum, level === n && { color: '#fff' }]}>{n}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sizeText, { fontSize: 16 }, level === n && { color: '#fff' }]}>{AI_LEVELS[n].name}</Text>
                <Text style={[styles.sizeSub, { fontSize: 12 }, level === n && { color: '#fff' }]}>{AI_LEVELS[n].description}</Text>
              </View>
            </Pressable>
          ))}
        </View>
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
          <Text style={styles.label}>Rules</Text>
          <View style={styles.sizes}>
            {(['traditional', 'callie'] as const).map((r) => (
              <Pressable key={r} onPress={() => setRules(r)} style={[styles.size, rules === r && styles.sizeOn]}>
                <Text style={[styles.sizeText, { fontSize: 15 }, rules === r && { color: '#fff' }]}>{r === 'traditional' ? 'Traditional' : "Callie's Custom"}</Text>
                <Text style={[styles.sizeSub, { textAlign: 'center', paddingHorizontal: 4 }, rules === r && { color: '#fff' }]}>
                  {r === 'traditional' ? '8 cards · ends on last draw' : '10 cards · 2 final plays · 1 mulligan/round'}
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
      {kind === 'caljo' && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Game length</Text>
          <View style={styles.sizes}>
            {[false, true].map((q) => (
              <Pressable key={String(q)} onPress={() => setQuick(q)} style={[styles.size, quick === q && styles.sizeOn]}>
                <Text style={[styles.sizeText, quick === q && { color: '#fff' }]}>{q ? '1 round' : 'To 100'}</Text>
                <Text style={[styles.sizeSub, quick === q && { color: '#fff' }]}>{q ? 'Quick game' : 'Full game · lowest wins'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {online && (
        <View style={{ gap: 10 }}>
          {friends.length > 0 && <Text style={styles.label}>Invite a friend</Text>}
          {friends.map((f) => (
            <View key={f.uid} style={styles.friendRow}>
              <Text style={styles.friendName}>{f.name}</Text>
              <Pressable onPress={() => invite(f)} disabled={busy} style={[styles.inviteButton, busy && { opacity: 0.4 }]} accessibilityLabel={`invite ${f.name}`}>
                <Text style={styles.inviteText}>Invite</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
      <Button
        label={busy ? 'Starting…' : online ? 'Get an invite code instead' : `Start ${info.name}`}
        variant={online && friends.length > 0 ? 'secondary' : 'primary'}
        onPress={start}
        disabled={busy || (online && !user)}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  note: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  error: { color: colors.danger },
  friendRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingVertical: 10, paddingHorizontal: 14 },
  friendName: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  inviteButton: { backgroundColor: colors.accent, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 18 },
  inviteText: { color: '#fff', fontWeight: '800' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  sizes: { flexDirection: 'row', gap: 8 },
  size: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  levelNum: { fontSize: 22, fontWeight: '800', color: colors.accent, width: 22, textAlign: 'center' },
  sizeOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  sizeText: { fontSize: 17, fontWeight: '800', color: colors.text },
  sizeSub: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
})
