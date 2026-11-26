import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import { useAuth } from '../src/lib/AuthContext'
import { signOutUser } from '../src/lib/auth'
import { isFirebaseConfigured } from '../src/lib/firebaseConfig'
import { GAME_NAMES, type Game } from '../src/lib/games'
import { useMyGames } from '../src/lib/useGames'
import { colors } from '../src/lib/theme'

export default function Home() {
  const { user } = useAuth()
  const { games, error } = useMyGames()

  const yourTurn = games.filter((g) => g.status === 'active' && isYourTurn(g, user?.uid))
  const theirTurn = games.filter((g) => g.status !== 'finished' && !isYourTurn(g, user?.uid))
  const finished = games.filter((g) => g.status === 'finished').slice(0, 10)

  return (
    <Screen>
      <View style={styles.hero}>
        <Text style={styles.title}>Two Player Games</Text>
        <Text style={styles.subtitle}>
          {user ? `Signed in as ${user.displayName || user.email}` : 'Play head-to-head, anywhere.'}
        </Text>
      </View>

      <View style={styles.actions}>
        {user ? (
          <>
            <Button label="New online game" onPress={() => router.push('/new?mode=online')} />
            <Button label="Join with a code" variant="secondary" onPress={() => router.push('/join')} />
          </>
        ) : (
          <Button
            label={isFirebaseConfigured ? 'Sign in to play online' : 'Online play: not set up yet'}
            disabled={!isFirebaseConfigured}
            onPress={() => router.push('/sign-in')}
          />
        )}
        <Button label="Play on this phone" variant="secondary" onPress={() => router.push('/new?mode=local')} />
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      <GameList title="Your turn" games={yourTurn} uid={user?.uid} />
      <GameList title="Waiting on them" games={theirTurn} uid={user?.uid} />
      <GameList title="Finished" games={finished} uid={user?.uid} />

      {games.length === 0 && <Text style={styles.empty}>No games yet — start one above.</Text>}

      {user && (
        <Pressable onPress={() => signOutUser()} style={{ alignSelf: 'center' }}>
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      )}
    </Screen>
  )
}

function isYourTurn(game: Game, uid: string | undefined): boolean {
  if (game.status !== 'active') return false
  if (game.mode === 'local') return true
  return game.playerUids[game.state.turn] === uid
}

function GameList({ title, games, uid }: { title: string; games: Game[]; uid?: string }) {
  if (games.length === 0) return null
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {games.map((g) => (
        <GameRow key={g.id} game={g} uid={uid} />
      ))}
    </View>
  )
}

function GameRow({ game, uid }: { game: Game; uid?: string }) {
  const me = game.mode === 'online' ? Math.max(0, game.playerUids.indexOf(uid ?? '')) : 0
  const them = me === 0 ? 1 : 0
  const opponent = game.mode === 'local' ? `${game.playerNames[0]} vs ${game.playerNames[1]}` : `vs ${game.playerNames[them] ?? '…'}`
  let detail: string
  if (game.status === 'waiting') detail = `Invite code ${game.inviteCode}`
  else if (game.mode === 'local') detail = `${game.state.scores[0]}–${game.state.scores[1]} · on this phone`
  else detail = `You ${game.state.scores[me]} – ${game.state.scores[them]} them`

  return (
    <Pressable style={styles.row} onPress={() => router.push(`/game/${game.id}`)}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{opponent}</Text>
        <Text style={styles.rowDetail}>
          {GAME_NAMES[game.kind]} · {detail}
        </Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  hero: { paddingTop: 24, paddingBottom: 8, gap: 4 },
  title: { fontSize: 34, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 15, color: colors.textMuted },
  actions: { gap: 10 },
  error: { color: colors.danger },
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowDetail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 24, color: colors.textMuted },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 12 },
  link: { color: colors.textMuted, fontSize: 14, padding: 8 },
})
