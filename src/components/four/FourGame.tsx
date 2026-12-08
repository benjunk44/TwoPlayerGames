import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useNewMoves } from '../useNewMoves'
import GameOverSummary from '../GameOverSummary'
import { playSound, preloadSounds } from '../../lib/sounds'
import { COLS, ROWS, landingIndex, type FourMove, type FourState, type PlayerIndex } from '../../games/four/engine'
import type { Game } from '../../lib/games'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'

const DISC = ['#D63A3A', '#F2B705'] as const
const DISC_NAMES = ['Red', 'Yellow'] as const

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: FourMove) => Promise<void>
  onRematch: () => void
}

export default function FourGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as FourState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const myTurn = state.status === 'active' && state.turn === actor
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)

  const { width } = useWindowDimensions()
  const cell = Math.floor((Math.min(width, 520) - 40) / COLS)
  const last = [...state.history].reverse().find((h) => h.type === 'drop')
  // Each player's most recent disc gets a glow.
  const lastByPlayer = new Set(
    ([0, 1] as PlayerIndex[]).map((p) => [...state.history].reverse().find((h) => h.type === 'drop' && h.player === p)?.index),
  )

  // A disc dropped since this screen was last shown falls into place, with a sound.
  const prevCount = useNewMoves(game.id, state.history.length)
  const newest = prevCount !== null ? state.history[state.history.length - 1] : undefined
  const animIndex = newest?.type === 'drop' ? newest.index : undefined
  const fall = useRef(new Animated.Value(animIndex !== undefined ? -(Math.floor(animIndex / COLS) + 1) : 0)).current
  useEffect(() => {
    preloadSounds(['click', 'fanfare'])
    if (animIndex === undefined) return
    Animated.timing(fall, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => {
      playSound(state.status === 'finished' && state.winner !== null ? 'fanfare' : 'click')
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const winSet = new Set(state.winLine ?? [])

  async function send(move: FourMove) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function drop(col: number) {
    if (!myTurn || busy) return
    setArmed(false)
    if (landingIndex(state.board, col) === -1) return setError('That column is full.')
    void send({ type: 'drop', col })
  }

  let message: string
  if (state.status === 'finished') {
    if (state.endReason === 'full') message = "It's a draw — the board is full!"
    else if (state.endReason === 'resigned') message = `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
    else message = `${names[state.winner!]} got four in a row!`
  } else if (error) message = error
  else if (myTurn) message = me === null ? `${names[state.turn]}: tap a column to drop a disc.` : 'Tap a column to drop your disc.'
  else message = `Waiting for ${names[state.turn]}…`

  return (
    <View style={gameStyles.container}>
      <PlayerBar
        names={names}
        me={me}
        turn={state.turn}
        active={state.status === 'active'}
        markers={[0, 1].map((p) => <View key={p} style={[styles.dot, { backgroundColor: DISC[p] }]} />)}
        values={[DISC_NAMES[0], DISC_NAMES[1]]}
      />
      <Text style={gameStyles.status}>
        {last ? `${names[last.player]} dropped in column ${last.col! + 1}` : `${names[state.turn]} goes first`}
      </Text>

      <View style={[styles.frame, { padding: cell * 0.12 }]}>
        <View style={{ flexDirection: 'row' }}>
          {[...Array(COLS).keys()].map((col) => (
            <Pressable
              key={col}
              onPress={() => drop(col)}
              disabled={!myTurn}
              accessibilityLabel={`column ${col + 1}`}
              style={({ pressed }) => [styles.column, pressed && myTurn && styles.columnPressed]}
            >
              {[...Array(ROWS).keys()].map((row) => {
                const i = row * COLS + col
                const v = state.board[i]
                return (
                  <View key={row} style={{ width: cell, height: cell, padding: cell * 0.08 }}>
                    <View
                      style={[
                        styles.hole,
                        v !== null && i !== animIndex && { backgroundColor: DISC[v] },
                        lastByPlayer.has(i) && i !== animIndex && styles.lastDrop,
                        last?.index === i && i !== animIndex && styles.lastDropNewest,
                        winSet.has(i) && i !== animIndex && styles.winning,
                      ]}
                    />
                    {i === animIndex && v !== null && (
                      <Animated.View
                        style={[
                          styles.fallingDisc,
                          { margin: cell * 0.08, backgroundColor: DISC[v], transform: [{ translateY: Animated.multiply(fall, cell) }] },
                        ]}
                      />
                    )}
                  </View>
                )
              })}
            </Pressable>
          ))}
        </View>
      </View>

      <Text style={[gameStyles.message, error && gameStyles.error, state.status === 'finished' && gameStyles.finished]}>{message}</Text>

      {state.status === 'finished' ? (
        <View style={gameStyles.actions}>
          <GameButton label="Rematch" primary onPress={onRematch} />
          <GameOverSummary
            gameId={game.id}
            show
            title={message}
            columns={names}
            rows={[
              { label: 'Color', values: [DISC_NAMES[0], DISC_NAMES[1]] },
              { label: 'Discs played', values: ([0, 1] as PlayerIndex[]).map((p) => state.history.filter((h) => h.type === 'drop' && h.player === p).length) },
              { label: 'Result', values: ([0, 1] as PlayerIndex[]).map((p) => (state.winner === null ? 'Draw' : state.winner === p ? 'Win' : 'Loss')) },
            ]}
            onRematch={onRematch}
          />
        </View>
      ) : (
        <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
          <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  dot: { width: 12, height: 12, borderRadius: 6 },
  frame: { backgroundColor: '#2456A6', borderRadius: 14 },
  column: { borderRadius: 10 },
  columnPressed: { backgroundColor: 'rgba(255,255,255,0.15)' },
  hole: { flex: 1, borderRadius: 999, backgroundColor: '#F6F1E7' },
  lastDrop: { borderWidth: 3, borderColor: 'rgba(255,213,79,0.75)' },
  lastDropNewest: { borderWidth: 4, borderColor: '#FFD54F', shadowColor: '#FFD54F', shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  fallingDisc: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 999 },
  winning: { borderWidth: 4, borderColor: '#FFFFFF' },
})
