import { StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Screen, { Button } from '../../src/components/Screen'
import GameSections from '../../src/components/GameList'
import { GAMES, isGameKind } from '../../src/games'
import { useAuth } from '../../src/lib/AuthContext'
import { isFirebaseConfigured } from '../../src/lib/firebaseConfig'
import { useMyGames } from '../../src/lib/useGames'
import { colors } from '../../src/lib/theme'
import { PAGE_INFO } from '../../src/lib/pageInfo'

export default function GameHub() {
  const { kind } = useLocalSearchParams<{ kind: string }>()
  const { user } = useAuth()
  const { visible: games, error } = useMyGames()

  if (!isGameKind(kind)) {
    return (
      <Screen title="Unknown game" back>
        <Text style={styles.muted}>That game doesn't exist.</Text>
      </Screen>
    )
  }
  const info = GAMES[kind]
  const mine = games.filter((g) => g.kind === kind)

  return (
    <Screen title={info.name} back info={PAGE_INFO.hub}>
      <Text style={styles.muted}>{info.tagline}</Text>
      <View style={styles.actions}>
        {user ? (
          <>
            <Button label="New online game" onPress={() => router.push(`/new?kind=${kind}&mode=online`)} />
            <Button label="Join with a code" variant="secondary" onPress={() => router.push('/join')} />
          </>
        ) : (
          <Button
            label={isFirebaseConfigured ? 'Sign in to play online' : 'Online play: not set up yet'}
            disabled={!isFirebaseConfigured}
            onPress={() => router.push('/sign-in')}
          />
        )}
        <Button label="Play on this phone" variant="secondary" onPress={() => router.push(`/new?kind=${kind}&mode=local`)} />
        {kind === 'checkers' && (
          <Button label="🤖 Play the computer" variant="secondary" onPress={() => router.push(`/new?kind=${kind}&mode=computer`)} />
        )}
        <Button label="How to play" variant="secondary" onPress={() => router.push(`/rules/${kind}`)} />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      <GameSections games={mine} uid={user?.uid} />
      {mine.length === 0 && <Text style={styles.empty}>No {info.name} games yet — start one above.</Text>}
    </Screen>
  )
}

const styles = StyleSheet.create({
  muted: { color: colors.textMuted, fontSize: 15 },
  actions: { gap: 10 },
  error: { color: colors.danger },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 12 },
})
