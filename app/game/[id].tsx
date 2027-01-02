import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Screen, { Button } from '../../src/components/Screen'
import InfoButton from '../../src/components/InfoButton'
import WordGame from '../../src/components/word/WordGame'
import CheckersGame from '../../src/components/checkers/CheckersGame'
import FourGame from '../../src/components/four/FourGame'
import BattleGame from '../../src/components/battle/BattleGame'
import GoGame from '../../src/components/go/GoGame'
import RummyGame from '../../src/components/rummy/RummyGame'
import CaljoGame from '../../src/components/caljo/CaljoGame'
import TwentyTwoGame from '../../src/components/twentytwo/TwentyTwoGame'
import HighlandGame from '../../src/components/highland/HighlandGame'
import { GAMES, type AnyMove, type PlayerIndex } from '../../src/games'
import { chooseCheckersMove } from '../../src/games/checkers/ai'
import type { CheckersState } from '../../src/games/checkers/engine'
import { useAuth } from '../../src/lib/AuthContext'
import { acceptInvite, cancelGame, createOnlineRematch, submitOnlineMove, type Game } from '../../src/lib/games'
import { createLocalRematch, submitLocalMove } from '../../src/lib/localGames'
import { useGame } from '../../src/lib/useGames'
import { hardReload } from '../../src/lib/connection'
import { useWordTheme } from '../../src/lib/WordThemeContext'
import { colors } from '../../src/lib/theme'
import { PAGE_INFO } from '../../src/lib/pageInfo'

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { user } = useAuth()
  const { game, loading, error, refresh } = useGame(id)
  const { theme } = useWordTheme()

  // The rematch being created, so extra taps join it instead of starting another game.
  const rematching = useRef<Promise<string> | null>(null)
  // Computer opponent: when it's the computer's turn, think for a moment, then move.
  const aiToMove =
    !!game?.ai && game.status === 'active' && game.kind === 'checkers' && game.state.turn === game.ai.seat ? game.version : null
  useEffect(() => {
    if (aiToMove === null || !game?.ai) return
    const { seat, level } = game.ai
    const t = setTimeout(() => {
      const state = game.state as CheckersState
      const path = chooseCheckersMove(state.board, seat, level)
      if (path) void submitLocalMove(game.id, { type: 'move', path }).catch(() => {})
    }, 650)
    return () => clearTimeout(t)
  }, [aiToMove]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <Screen back scroll={false}>
        <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />
      </Screen>
    )
  }
  if (error || !game) {
    return (
      <Screen title="Game not found" back>
        <Text style={styles.muted}>{error ?? 'This game no longer exists.'}</Text>
      </Screen>
    )
  }

  if (game.status === 'waiting') return <WaitingRoom game={game} />
  if (game.status === 'invited') return <InvitePending game={game} uid={user?.uid} />

  const local = game.mode === 'local'
  // Against the computer you always play your own seat; pass-and-play acts for whoever's turn it is.
  const seat = game.ai ? ((game.ai.seat === 0 ? 1 : 0) as PlayerIndex) : local ? null : (game.playerUids.indexOf(user?.uid ?? '') as PlayerIndex | -1)
  if (seat === -1) {
    return (
      <Screen title="Not your game" back>
        <Text style={styles.muted}>You're not one of the players in this game.</Text>
      </Screen>
    )
  }

  async function onMove(move: AnyMove) {
    if (local) await submitLocalMove(game!.id, move)
    else await submitOnlineMove(game!.id, user!.uid, move)
  }

  async function onRematch() {
    rematching.current ??= local ? createLocalRematch(game!.id) : createOnlineRematch(game!, user!)
    try {
      router.replace(`/game/${await rematching.current}`)
    } catch (e) {
      rematching.current = null
      throw e
    }
  }

  return (
    <Screen
      right={
        <View style={styles.topActions}>
          <InfoButton onPress={() => router.push(`/rules/${game.kind}`)} tint={game.kind === 'word' ? theme.accent : undefined} />
          <RefreshButton onRefresh={refresh} tint={game.kind === 'word' ? theme.accent : undefined} />
        </View>
      }
      back
      scroll={game.kind === 'battle' || game.kind === 'go'}
      background={game.kind === 'word' ? theme.background : undefined}
      tint={game.kind === 'word' ? theme.accent : undefined}
    >
      {/* Remount on every move so per-turn UI state (placed tiles, selection) resets cleanly. */}
      {(() => {
        const key = `${game.id}:${game.version}`
        const props = { game, me: seat, onMove, onRematch }
        switch (game.kind) {
          case 'checkers':
            return <CheckersGame key={key} {...props} />
          case 'four':
            return <FourGame key={key} {...props} />
          case 'battle':
            return <BattleGame key={key} {...props} />
          case 'go':
            return <GoGame key={key} {...props} />
          case 'rummy':
            return <RummyGame key={key} {...props} />
          case 'highland':
            return <HighlandGame key={key} {...props} />
          case 'caljo':
            return <CaljoGame key={key} {...props} />
          case 'twentytwo':
            return <TwentyTwoGame key={key} {...props} />
          default:
            return <WordGame key={key} {...props} />
        }
      })()}
    </Screen>
  )
}

/** Pulls the latest move from the server, for when an update seems slow to arrive. */
function RefreshButton({ onRefresh, tint }: { onRefresh: () => Promise<void>; tint?: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle')
  async function press() {
    setState('busy')
    try {
      await onRefresh()
      setState('done')
    } catch {
      // The connection is stuck: reload the app, which always gets the latest state.
      if (hardReload()) return
      setState('failed')
    }
    setTimeout(() => setState('idle'), 1500)
  }
  const label = { idle: '↻ Refresh', busy: 'Refreshing…', done: '✓ Up to date', failed: "Couldn't refresh" }[state]
  return (
    <Pressable onPress={press} disabled={state === 'busy'} hitSlop={10} accessibilityLabel="refresh game">
      <Text style={[styles.refresh, tint ? { color: tint } : null, state === 'failed' && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  )
}

function InvitePending({ game, uid }: { game: Game; uid?: string }) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const invitee = game.playerUids[1] === uid
  async function run(fn: () => Promise<void>, leave: boolean) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      if (leave) router.replace('/')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Screen title={invitee ? 'Game invitation' : 'Invitation sent'} back info={PAGE_INFO.invite}>
      <Text style={styles.muted}>
        {invitee
          ? `${game.playerNames[0]} invited you to play ${GAMES[game.kind].name}.`
          : `Waiting for ${game.playerNames[1]} to accept your ${GAMES[game.kind].name} invitation. They'll see it in their Current Games tab. This screen updates automatically.`}
      </Text>
      {error && <Text style={{ color: colors.danger }}>{error}</Text>}
      {invitee ? (
        <>
          <Button label={busy ? 'Starting…' : 'Accept'} disabled={busy} onPress={() => run(() => acceptInvite(user!, game.id), false)} />
          <Button label="Decline" variant="secondary" disabled={busy} onPress={() => run(() => cancelGame(game.id), true)} />
        </>
      ) : (
        <Button label="Cancel invitation" variant="secondary" disabled={busy} onPress={() => run(() => cancelGame(game.id), true)} />
      )}
    </Screen>
  )
}

function WaitingRoom({ game }: { game: Game }) {
  const code = game.inviteCode ?? ''
  return (
    <Screen title="Waiting for opponent" back info={PAGE_INFO.waiting}>
      <Text style={styles.muted}>Send this code to your opponent. They open the app, tap “Join with a code”, and enter it.</Text>
      <View style={styles.codeBox}>
        <Text style={styles.code}>{code}</Text>
      </View>
      <Button
        label="Share code"
        onPress={() =>
          Share.share({ message: `Play ${GAMES[game.kind].name} with me! Open Two Player Games, tap "Join with a code" and enter ${code}` })
        }
      />
      <Text style={styles.muted}>This screen updates automatically once they join.</Text>
      <Pressable onPress={() => router.replace('/')} style={{ alignSelf: 'center' }}>
        <Text style={styles.link}>Back to home</Text>
      </Pressable>
    </Screen>
  )
}

const styles = StyleSheet.create({
  muted: { color: colors.textMuted, fontSize: 15, lineHeight: 22 },
  codeBox: { backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 24, alignItems: 'center', borderWidth: 2, borderColor: colors.accent },
  code: { fontSize: 44, fontWeight: '800', letterSpacing: 8, color: colors.text },
  link: { color: colors.accent, padding: 8 },
  refresh: { color: colors.accent, fontSize: 15, fontWeight: '600', paddingVertical: 4 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  info: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  infoText: { color: colors.accent, fontWeight: '900', fontSize: 15, fontStyle: 'italic', fontFamily: 'Georgia, serif' },
})
