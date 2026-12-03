import { useEffect, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { router, usePathname } from 'expo-router'
import { GAMES } from '../games'
import { useAuth } from '../lib/AuthContext'
import { isYourTurn, type Game } from '../lib/games'
import { useMyGames } from '../lib/useGames'
import { colors } from '../lib/theme'
import GameArt from './GameArt'

/**
 * Pops up "It's your turn" whenever one of your online games becomes your move -- anywhere in
 * the app except while you're inside a game.
 */
export default function TurnWatcher() {
  const { user } = useAuth()
  const { games, onlineLoaded } = useMyGames()
  const pathname = usePathname()
  const inGame = pathname.startsWith('/game/')
  const known = useRef<Map<string, boolean> | null>(null) // game id -> was it my turn
  const [queue, setQueue] = useState<Game[]>([])

  useEffect(() => {
    known.current = null
    setQueue([])
  }, [user?.uid])

  useEffect(() => {
    if (!user || !onlineLoaded) return
    const online = games.filter((g) => g.mode === 'online')
    const now = new Map(online.map((g) => [g.id, isYourTurn(g, user.uid)]))
    const before = known.current
    known.current = now
    if (!before) return // first load: games already waiting are shown by the badge, not pop-ups
    const fresh = online.filter((g) => now.get(g.id) && !before.get(g.id))
    if (fresh.length === 0 || inGame) return
    setQueue((q) => [...q.filter((x) => !fresh.some((f) => f.id === x.id)), ...fresh])
  }, [games, onlineLoaded, user, inGame])

  // Entering a game clears anything pending.
  useEffect(() => {
    if (inGame) setQueue([])
  }, [inGame])

  const game = queue[0]
  if (!game || inGame || !user) return null
  const me = game.playerUids.indexOf(user.uid)
  const opponent = game.playerNames[me === 0 ? 1 : 0] ?? 'your opponent'
  const close = () => setQueue((q) => q.slice(1))

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <GameArt kind={game.kind} />
          <Text style={styles.title}>It's your turn!</Text>
          <Text style={styles.sub}>
            {GAMES[game.kind].name} vs {opponent}
          </Text>
          <View style={styles.buttons}>
            <Pressable style={styles.button} onPress={close}>
              <Text style={styles.buttonText}>Later</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.primary]}
              onPress={() => {
                close()
                router.push(`/game/${game.id}`)
              }}
            >
              <Text style={[styles.buttonText, { color: '#fff' }]}>Play now</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 20, gap: 10, width: '100%', maxWidth: 360, alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sub: { fontSize: 15, color: colors.textMuted },
  buttons: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 6 },
  button: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  buttonText: { fontWeight: '700', fontSize: 15, color: colors.text },
})
