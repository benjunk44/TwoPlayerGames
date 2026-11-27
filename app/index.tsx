import { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import Screen from '../src/components/Screen'
import PushCard from '../src/components/PushCard'
import { GAMES, GAME_KINDS, type GameKind } from '../src/games'
import { useAuth } from '../src/lib/AuthContext'
import { signOutUser } from '../src/lib/auth'
import { isFirebaseConfigured } from '../src/lib/firebaseConfig'
import { isYourTurn } from '../src/lib/games'
import { disablePush, setYourTurnCount } from '../src/lib/notifications'
import { useMyGames } from '../src/lib/useGames'
import { colors } from '../src/lib/theme'

export default function Home() {
  const { user } = useAuth()
  const { games } = useMyGames()

  const yourTurn = (kind: GameKind) =>
    games.filter((g) => g.kind === kind && g.mode === 'online' && isYourTurn(g, user?.uid)).length
  const totalYourTurn = GAME_KINDS.reduce((n, k) => n + yourTurn(k), 0)

  useEffect(() => setYourTurnCount(totalYourTurn), [totalYourTurn])

  async function signOut() {
    if (user) await disablePush(user.uid)
    await signOutUser()
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Text style={styles.title}>Two Player Games</Text>
        <Text style={styles.subtitle}>Pick a game</Text>
      </View>

      {GAME_KINDS.map((kind) => (
        <Pressable key={kind} style={styles.card} onPress={() => router.push(`/play/${kind}`)}>
          <GameArt kind={kind} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.cardTitle}>{GAMES[kind].name}</Text>
            <Text style={styles.cardText}>{GAMES[kind].tagline}</Text>
            {yourTurn(kind) > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  Your turn in {yourTurn(kind)} game{yourTurn(kind) === 1 ? '' : 's'}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}

      {user && <PushCard uid={user.uid} />}

      <View style={styles.account}>
        {user ? (
          <>
            <Text style={styles.muted}>Signed in as {user.displayName || user.email}</Text>
            <Pressable onPress={signOut}>
              <Text style={styles.link}>Sign out</Text>
            </Pressable>
          </>
        ) : isFirebaseConfigured ? (
          <Pressable onPress={() => router.push('/sign-in')}>
            <Text style={styles.link}>Sign in to play online</Text>
          </Pressable>
        ) : (
          <Text style={styles.muted}>Online play isn't set up yet — you can still play on this phone.</Text>
        )}
      </View>
    </Screen>
  )
}

function GameArt({ kind }: { kind: GameKind }) {
  if (kind === 'word') {
    return (
      <View style={styles.art}>
        <View style={styles.tile}>
          <Text style={styles.tileLetter}>W</Text>
        </View>
      </View>
    )
  }
  if (kind === 'checkers') {
    return (
      <View style={styles.art}>
        <View style={styles.checker}>
          <View style={styles.checkerRing} />
        </View>
      </View>
    )
  }
  if (kind === 'four') {
    return (
      <View style={[styles.art, { backgroundColor: '#2456A6' }]}>
        <View style={styles.discGrid}>
          {['#D63A3A', '#F2B705', '#F2B705', '#D63A3A'].map((c, i) => (
            <View key={i} style={[styles.disc, { backgroundColor: c }]} />
          ))}
        </View>
      </View>
    )
  }
  if (kind === 'rummy') {
    return (
      <View style={[styles.art, { backgroundColor: '#1F6B4A' }]}>
        <View style={styles.miniCard}>
          <Text style={{ color: '#C62828', fontWeight: '900', fontSize: 15 }}>A♥</Text>
        </View>
      </View>
    )
  }
  if (kind === 'highland') {
    return (
      <View style={[styles.art, { backgroundColor: '#4A5D6E' }]}>
        <Text style={{ fontSize: 32 }}>🏔️</Text>
      </View>
    )
  }
  if (kind === 'battle') {
    return (
      <View style={[styles.art, { backgroundColor: '#1B6A8A' }]}>
        <Text style={{ fontSize: 34 }}>⚓</Text>
      </View>
    )
  }
  return (
    <View style={[styles.art, { backgroundColor: '#DCB36B' }]}>
      <View style={styles.discGrid}>
        {['#1C1C1C', '#F7F6F0', '#F7F6F0', '#1C1C1C'].map((c, i) => (
          <View key={i} style={[styles.disc, { backgroundColor: c }]} />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  hero: { paddingTop: 24, paddingBottom: 4, gap: 2 },
  title: { fontSize: 34, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 16, color: colors.textMuted },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 22, fontWeight: '800', color: colors.text },
  cardText: { fontSize: 14, color: colors.textMuted, lineHeight: 19 },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  chevron: { fontSize: 28, color: colors.textMuted },
  art: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 40, height: 40, borderRadius: 6, backgroundColor: colors.tile, borderBottomWidth: 4, borderColor: colors.tileBorder, alignItems: 'center', justifyContent: 'center' },
  tileLetter: { fontSize: 22, fontWeight: '800', color: colors.tileText },
  checker: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#C0392B', borderBottomWidth: 4, borderColor: '#7E2419', alignItems: 'center', justifyContent: 'center' },
  miniCard: { width: 34, height: 46, borderRadius: 5, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  discGrid: { width: 44, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  disc: { width: 20, height: 20, borderRadius: 10 },
  checkerRing: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#E57A6E' },
  account: { alignItems: 'center', gap: 4, marginTop: 8 },
  muted: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  link: { color: colors.accent, fontSize: 15, fontWeight: '600', padding: 8 },
})
