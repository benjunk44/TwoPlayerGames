import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { GAMES } from '../games'
import { isYourTurn, type Game } from '../lib/games'
import { colors } from '../lib/theme'

/** Groups games into Your turn / Waiting on them / Finished. */
export default function GameSections({ games, uid, showGameName }: { games: Game[]; uid?: string; showGameName?: boolean }) {
  const yourTurn = games.filter((g) => isYourTurn(g, uid))
  const theirTurn = games.filter((g) => g.status !== 'finished' && !isYourTurn(g, uid))
  const finished = games.filter((g) => g.status === 'finished').slice(0, 10)
  return (
    <>
      <Section title="Your turn" games={yourTurn} uid={uid} showGameName={showGameName} />
      <Section title="Waiting on them" games={theirTurn} uid={uid} showGameName={showGameName} />
      <Section title="Finished" games={finished} uid={uid} showGameName={showGameName} />
    </>
  )
}

function Section({ title, games, uid, showGameName }: { title: string; games: Game[]; uid?: string; showGameName?: boolean }) {
  if (games.length === 0) return null
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {games.map((g) => (
        <GameRow key={g.id} game={g} uid={uid} showGameName={showGameName} />
      ))}
    </View>
  )
}

function GameRow({ game, uid, showGameName }: { game: Game; uid?: string; showGameName?: boolean }) {
  const info = GAMES[game.kind]
  const me = game.mode === 'online' ? (Math.max(0, game.playerUids.indexOf(uid ?? '')) as 0 | 1) : 0
  const them = me === 0 ? 1 : 0
  const title = game.mode === 'local' ? `${game.playerNames[0]} vs ${game.playerNames[1]}` : `vs ${game.playerNames[them] ?? '…'}`
  let detail: string
  if (game.status === 'waiting') detail = `Invite code ${game.inviteCode}`
  else if (game.status === 'invited') detail = me === 1 ? 'Invited you — tap to accept' : 'Invite sent'
  else detail = info.detail(game.state, me, game.mode === 'local') + (game.mode === 'local' ? ' · on this phone' : '')

  return (
    <Pressable style={styles.row} onPress={() => router.push(`/game/${game.id}`)}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>
          {showGameName ? `${info.name} · ` : ''}
          {detail}
        </Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowDetail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 24, color: colors.textMuted },
})
