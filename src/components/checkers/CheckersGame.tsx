import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import {
  SIZE,
  applyCheckersMove,
  isDark,
  legalMoves,
  pieceCounts,
  type CheckersMove,
  type CheckersRecord,
  type CheckersState,
  type PlayerIndex,
} from '../../games/checkers/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'

interface Props {
  game: Game
  /** Signed-in player's seat online; null for pass-and-play. */
  me: PlayerIndex | null
  onMove: (move: CheckersMove) => Promise<void>
  onRematch: () => void
}

const PIECE_COLORS = ['#C0392B', '#2B2620'] as const
const PIECE_NAMES = ['Red', 'Black'] as const

export default function CheckersGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as CheckersState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const myTurn = state.status === 'active' && state.turn === actor
  // Online, each player sees their own pieces at the bottom. Pass-and-play keeps Red at the bottom.
  const flipped = me === 1

  const [path, setPath] = useState<number[]>([])
  const [complete, setComplete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmResign, setConfirmResign] = useState(false)

  const { width } = useWindowDimensions()
  const cell = Math.floor((Math.min(width, 520) - 24) / SIZE)

  const legal = useMemo(() => (myTurn ? legalMoves(state.board, actor) : []), [myTurn, state.board, actor])
  const mustJump = legal.length > 0 && Math.abs(legal[0][1] - legal[0][0]) > SIZE + 1

  const candidates = legal.filter((m) => path.every((sq, k) => m[k] === sq))
  const movable = new Set(legal.map((m) => m[0]))
  const nextSquares = new Set(complete ? [] : candidates.filter((m) => m.length > path.length).map((m) => m[path.length]))

  // Show the completed move on the board before it's confirmed.
  const shownBoard = useMemo(() => {
    if (!complete) return state.board
    const r = applyCheckersMove(state, actor, { type: 'move', path })
    return r.ok ? r.state.board : state.board
  }, [complete, path, state, actor])

  const lastMove = [...state.history].reverse().find((h) => h.type === 'move')
  const lastSquares = new Set(lastMove?.path ?? [])
  const counts = pieceCounts(state.board)

  function tap(sq: number) {
    if (!myTurn || busy || complete) return
    setError(null)
    setConfirmResign(false)
    if (path.length <= 1 && movable.has(sq)) {
      setPath(path[0] === sq ? [] : [sq])
      return
    }
    if (nextSquares.has(sq)) {
      const next = [...path, sq]
      setPath(next)
      if (legal.some((m) => m.length === next.length && m.every((s, k) => s === next[k]))) setComplete(true)
      return
    }
    const piece = state.board[sq]
    if (piece && piece.p === actor && !movable.has(sq)) {
      setError(mustJump ? 'You have a jump available — you must take it.' : "That piece can't move.")
    }
  }

  function undo() {
    setPath([])
    setComplete(false)
  }

  async function send(move: CheckersMove) {
    setBusy(true)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  let message: string
  if (state.status === 'finished') message = finishedText(state, names)
  else if (error) message = error
  else if (!myTurn) message = `Waiting for ${names[state.turn]}…`
  else if (complete) message = 'Confirm your move, or undo.'
  else if (path.length > 1) message = 'Keep jumping — tap the next landing square.'
  else if (path.length === 1) message = mustJump ? 'Tap where to jump.' : 'Tap where to move.'
  else message = mustJump ? 'You must jump! Tap a highlighted piece.' : `${me === null ? names[state.turn] + ': tap' : 'Tap'} a piece to move.`

  const rows = [...Array(SIZE).keys()]
  return (
    <View style={styles.container}>
      <View style={styles.scores}>
        {([0, 1] as PlayerIndex[]).map((p) => (
          <View key={p} style={[styles.scoreCard, state.status === 'active' && state.turn === p && styles.scoreCardActive]}>
            <View style={styles.scoreHead}>
              <View style={[styles.dot, { backgroundColor: PIECE_COLORS[p] }]} />
              <Text style={styles.scoreName} numberOfLines={1}>
                {names[p]}
                {me !== null && p === me ? ' (you)' : ''}
              </Text>
            </View>
            <Text style={styles.scoreValue}>
              {counts[p]} <Text style={styles.scoreUnit}>pieces</Text>
            </Text>
          </View>
        ))}
      </View>

      <Text style={styles.status} numberOfLines={1}>
        {lastMove ? describe(lastMove, names) : `${names[state.turn]} (${PIECE_NAMES[state.turn]}) goes first`}
      </Text>

      <View style={[styles.board, { width: cell * SIZE + 8, height: cell * SIZE + 8 }]}>
        {rows.map((vr) => (
          <View key={vr} style={{ flexDirection: 'row' }}>
            {rows.map((vc) => {
              const sq = flipped ? (SIZE - 1 - vr) * SIZE + (SIZE - 1 - vc) : vr * SIZE + vc
              const dark = isDark(sq)
              const piece = shownBoard[sq]
              const inPath = path.includes(sq)
              const selectable = myTurn && path.length === 0 && movable.has(sq)
              return (
                <Pressable
                  key={vc}
                  onPress={() => tap(sq)}
                  style={[
                    { width: cell, height: cell },
                    styles.square,
                    dark ? styles.dark : styles.light,
                    dark && lastSquares.has(sq) && styles.lastMove,
                    inPath && styles.pathSquare,
                  ]}
                  accessibilityLabel={`square ${sq}${piece ? ` ${PIECE_NAMES[piece.p]}${piece.king ? ' king' : ''}` : ''}`}
                >
                  {piece && (
                    <View
                      style={[
                        styles.piece,
                        { width: cell * 0.78, height: cell * 0.78, borderRadius: cell, backgroundColor: PIECE_COLORS[piece.p] },
                        selectable && mustJump && styles.mustJump,
                        path[0] === sq && styles.selected,
                      ]}
                    >
                      <View style={[styles.pieceRing, { borderRadius: cell }]} />
                      {piece.king && <Text style={[styles.crown, { fontSize: cell * 0.4 }]}>♛</Text>}
                    </View>
                  )}
                  {nextSquares.has(sq) && <View style={[styles.target, { width: cell * 0.3, height: cell * 0.3, borderRadius: cell }]} />}
                </Pressable>
              )
            })}
          </View>
        ))}
      </View>

      <Text style={[styles.message, error && styles.error, state.status === 'finished' && styles.finished]}>{message}</Text>

      <View style={styles.actions}>
        {state.status === 'finished' ? (
          <Btn label="Rematch" primary onPress={onRematch} />
        ) : complete ? (
          <>
            <Btn label="Undo" onPress={undo} />
            <Btn label={busy ? '…' : 'Confirm move'} primary disabled={busy} onPress={() => send({ type: 'move', path })} />
          </>
        ) : path.length > 0 ? (
          <Btn label="Cancel" onPress={undo} />
        ) : null}
      </View>

      {state.status === 'active' && (
        <Pressable
          onPress={() => (confirmResign ? send({ type: 'resign' }) : setConfirmResign(true))}
          style={{ alignSelf: 'flex-end' }}
        >
          <Text style={[styles.link, confirmResign && { color: colors.danger }]}>
            {confirmResign ? 'Tap again to resign' : 'Resign'}
          </Text>
        </Pressable>
      )}
    </View>
  )
}

function Btn({ label, onPress, primary, disabled }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.button, primary && styles.primary, disabled && { opacity: 0.4 }]}>
      <Text style={primary ? styles.primaryText : styles.buttonText}>{label}</Text>
    </Pressable>
  )
}

function describe(move: CheckersRecord, names: string[]): string {
  const who = names[move.player]
  const parts = [move.captures ? `${who} jumped ${move.captures} piece${move.captures === 1 ? '' : 's'}` : `${who} moved`]
  if (move.promoted) parts.push('and got a king!')
  return parts.join(' ')
}

function finishedText(state: CheckersState, names: string[]): string {
  if (state.endReason === 'draw') return "It's a draw — 40 moves each with no captures."
  const winner = names[state.winner!]
  const loser = names[state.winner === 0 ? 1 : 0]
  if (state.endReason === 'resigned') return `${loser} resigned — ${winner} wins!`
  return `${winner} wins! ${loser} has no moves left.`
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', paddingHorizontal: 12, gap: 10 },
  scores: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 520 },
  scoreCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 2, borderColor: 'transparent' },
  scoreCardActive: { borderColor: colors.accent },
  scoreHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  scoreName: { color: colors.textMuted, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  scoreValue: { color: colors.text, fontSize: 24, fontWeight: '800' },
  scoreUnit: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  status: { color: colors.textMuted, fontSize: 13, alignSelf: 'stretch', textAlign: 'center' },
  board: { backgroundColor: '#5C4326', padding: 4, borderRadius: 8 },
  square: { alignItems: 'center', justifyContent: 'center' },
  light: { backgroundColor: '#EBD9B4' },
  dark: { backgroundColor: '#8B6A43' },
  lastMove: { backgroundColor: '#A57E4E' },
  pathSquare: { backgroundColor: '#3F8F7D' },
  piece: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pieceRing: { position: 'absolute', top: '14%', left: '14%', right: '14%', bottom: '14%', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  crown: { color: '#F4D58D', fontWeight: '800' },
  selected: { borderWidth: 3, borderColor: '#F4D58D' },
  mustJump: { borderWidth: 3, borderColor: '#F4D58D' },
  target: { position: 'absolute', backgroundColor: '#F4D58D', opacity: 0.9 },
  message: { color: colors.textMuted, fontSize: 14, textAlign: 'center', minHeight: 20 },
  error: { color: colors.danger, fontWeight: '600' },
  finished: { color: colors.text, fontSize: 16, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 520, justifyContent: 'center' },
  button: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  buttonText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  link: { color: colors.textMuted, fontSize: 13, paddingVertical: 6 },
})
