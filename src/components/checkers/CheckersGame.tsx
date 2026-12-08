import { useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useNewMoves } from '../useNewMoves'
import MoveToast from '../MoveToast'
import GameOverSummary from '../GameOverSummary'
import { playSound, preloadSounds } from '../../lib/sounds'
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
  const [boardTheme, setBoardThemeState] = useState<BoardTheme>(loadBoardTheme)
  const [pickTheme, setPickTheme] = useState(false)
  const bt = BOARD_THEMES[boardTheme]

  // New moves since last shown: sound + (online) "your turn" pop-up.
  const prevCount = useNewMoves(game.id, state.history.length)
  const newest = prevCount !== null ? state.history[state.history.length - 1] : undefined
  const [toast] = useState(() =>
    !game.ai && newest && me !== null && state.status === 'active' && state.turn === me && newest.player !== me ? describe(newest, names, me) + '.' : null,
  )
  useEffect(() => {
    preloadSounds(['click', 'thud', 'crown', 'fanfare'])
    if (!newest) return
    if (state.status === 'finished') playSound('fanfare')
    else if (newest.promoted) playSound('crown')
    else if (newest.captures) playSound('thud')
    else playSound('click')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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
  const lastEnds = new Set(lastMove?.path ? [lastMove.path[0], lastMove.path[lastMove.path.length - 1]] : [])
  const lastSquares = new Set(lastMove?.path ?? [])
  // Squares where pieces were captured on the last move (midpoints of each jump).
  const capturedSquares = new Set(
    (lastMove?.path ?? []).slice(1).flatMap((b, k) => {
      const a = lastMove!.path![k]
      return Math.abs(b - a) > SIZE + 1 ? [(a + b) / 2] : []
    }),
  )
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
  else if (!myTurn) message = game.ai ? `${names[state.turn]} is thinking…` : `Waiting for ${names[state.turn]}…`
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

      <View style={[styles.board, { width: cell * SIZE + 8, height: cell * SIZE + 8, backgroundColor: bt.frame }]}>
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
                    { backgroundColor: dark ? bt.dark : bt.light },
                    dark && lastSquares.has(sq) && { backgroundColor: bt.trail },
                    dark && lastEnds.has(sq) && { backgroundColor: bt.last },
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
                  {capturedSquares.has(sq) && !piece && <Text style={[styles.captured, { fontSize: cell * 0.5 }]}>✕</Text>}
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

      <View style={styles.footer}>
        <Pressable onPress={() => setPickTheme(true)} style={styles.themeButton}>
          <Text style={styles.themeText}>🎨 Board</Text>
        </Pressable>
        {state.status === 'active' && (
          <Pressable onPress={() => (confirmResign ? send({ type: 'resign' }) : setConfirmResign(true))}>
            <Text style={[styles.link, confirmResign && { color: colors.danger }]}>
              {confirmResign ? 'Tap again to resign' : 'Resign'}
            </Text>
          </Pressable>
        )}
      </View>

      <MoveToast text={toast} title="Your turn!" />

      <GameOverSummary
        gameId={game.id}
        show={state.status === 'finished'}
        title={finishedText(state, names)}
        columns={names}
        rows={summaryRows(state)}
        onRematch={onRematch}
      />

      <Modal visible={pickTheme} transparent animationType="fade" onRequestClose={() => setPickTheme(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setPickTheme(false)}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Board colors</Text>
            <Text style={styles.message}>Only changes what you see.</Text>
            <View style={styles.swatches}>
              {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((id) => {
                const t = BOARD_THEMES[id]
                return (
                  <Pressable
                    key={id}
                    onPress={() => {
                      saveBoardTheme(id)
                      setBoardThemeState(id)
                      setPickTheme(false)
                    }}
                    style={[styles.swatch, { borderColor: id === boardTheme ? colors.accent : colors.border }]}
                  >
                    <View style={[styles.swatchBoard, { backgroundColor: t.frame }]}>
                      {[0, 1, 2, 3].map((k) => (
                        <View key={k} style={{ width: 22, height: 22, backgroundColor: k === 1 || k === 2 ? t.dark : t.light }} />
                      ))}
                    </View>
                    <Text style={styles.swatchName}>
                      {id === boardTheme ? '✓ ' : ''}
                      {t.name}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        </Pressable>
      </Modal>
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

function describe(move: CheckersRecord, names: string[], me: PlayerIndex | null = null): string {
  const who = names[move.player]
  const yours = me !== null && move.player !== me ? 'your' : ''
  const parts = [
    move.captures
      ? `${who} jumped ${move.captures} ${yours ? 'of your pieces' : `piece${move.captures === 1 ? '' : 's'}`}`
      : `${who} moved`,
  ]
  if (move.promoted) parts.push('and got a king!')
  return parts.join(' ')
}

type BoardTheme = 'wood' | 'midnight' | 'marble' | 'forest'
const BOARD_THEMES: Record<BoardTheme, { name: string; light: string; dark: string; frame: string; trail: string; last: string }> = {
  wood: { name: 'Classic wood', light: '#EBD9B4', dark: '#8B6A43', frame: '#5C4326', trail: '#A57E4E', last: '#D9A93A' },
  midnight: { name: 'Midnight', light: '#3A4A5C', dark: '#1C2735', frame: '#0E1621', trail: '#2C4A63', last: '#C9A227' },
  marble: { name: 'Marble', light: '#F2F2EE', dark: '#9AA3AD', frame: '#5D6670', trail: '#B6BEC6', last: '#E0B23C' },
  forest: { name: 'Forest', light: '#DCE6C8', dark: '#4F7A3E', frame: '#2F4A26', trail: '#6E9A55', last: '#E0B23C' },
}
const BOARD_KEY = 'twoplayergames.checkersBoard'
function loadBoardTheme(): BoardTheme {
  try {
    const v = globalThis.localStorage?.getItem(BOARD_KEY)
    return v && v in BOARD_THEMES ? (v as BoardTheme) : 'wood'
  } catch {
    return 'wood'
  }
}
function saveBoardTheme(t: BoardTheme) {
  try {
    globalThis.localStorage?.setItem(BOARD_KEY, t)
  } catch {
    // ignore
  }
}

function summaryRows(state: CheckersState) {
  const pieces = (p: PlayerIndex) => state.board.filter((x) => x && x.p === p).length
  const kings = (p: PlayerIndex) => state.board.filter((x) => x && x.p === p && x.king).length
  const moves = (p: PlayerIndex) => state.history.filter((h) => h.type === 'move' && h.player === p).length
  const caps = (p: PlayerIndex) => state.history.filter((h) => h.player === p).reduce((s, h) => s + (h.captures ?? 0), 0)
  return [
    { label: 'Pieces left', values: [pieces(0), pieces(1)] },
    { label: 'Kings', values: [kings(0), kings(1)] },
    { label: 'Captures', values: [caps(0), caps(1)] },
    { label: 'Moves', values: [moves(0), moves(1)] },
  ]
}

function finishedText(state: CheckersState, names: string[]): string {
  if (state.endReason === 'draw') return "It's a draw — 40 moves each with no captures."
  const winner = names[state.winner!]
  const loser = names[state.winner === 0 ? 1 : 0]
  if (state.endReason === 'resigned') return `${loser} resigned — ${winner} wins!`
  return `${winner} wins! ${loser} ${loser === 'You' ? 'have' : 'has'} no moves left.`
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
  captured: { color: '#B23A2B', fontWeight: '900', opacity: 0.75 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 520 },
  themeButton: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  themeText: { fontWeight: '700', color: colors.text },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 10, alignItems: 'center', maxWidth: 360 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  swatch: { width: 130, padding: 8, borderRadius: 12, borderWidth: 3, alignItems: 'center', gap: 6 },
  swatchBoard: { width: 52, height: 52, padding: 4, borderRadius: 6, flexDirection: 'row', flexWrap: 'wrap' },
  swatchName: { fontSize: 13, fontWeight: '700', color: colors.text },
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
