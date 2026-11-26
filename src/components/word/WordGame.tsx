import { useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Board from './Board'
import Rack, { type RackSlot } from './Rack'
import {
  evaluatePlay,
  type BoardTile,
  type Move,
  type MoveRecord,
  type Placement,
  type PlayerIndex,
  type WordGameState,
} from '../../games/word/engine'
import { isWord } from '../../games/word/dictionary'
import { BLANK, BOARD_SIZE, RACK_SIZE } from '../../games/word/rules'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'

interface Props {
  game: Game
  /** The signed-in player's seat for online games; null for pass-and-play (acts as whoever's turn it is). */
  me: PlayerIndex | null
  onMove: (move: Move) => Promise<void>
  onRematch: () => void
}

interface Pending extends Placement {
  slot: number
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export default function WordGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as WordGameState
  const { playerNames } = game
  const names = [playerNames[0], playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const isLocal = me === null
  const myTurn = state.status === 'active' && state.turn === actor
  const rack = state.racks[actor]

  const [order, setOrder] = useState<number[]>(() => rack.map((_, i) => i))
  const [pending, setPending] = useState<Pending[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [swapMode, setSwapMode] = useState(false)
  const [swapSel, setSwapSel] = useState<Set<number>>(new Set())
  const [blankAt, setBlankAt] = useState<{ slot: number; index: number } | null>(null)
  const [confirm, setConfirm] = useState<'pass' | 'resign' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState(false)
  const [revealed, setRevealed] = useState(!isLocal || state.status !== 'active')

  const { width } = useWindowDimensions()
  const boardWidth = Math.min(width, 560) - 16
  const baseCell = Math.floor((boardWidth - 4) / BOARD_SIZE)
  const cellSize = zoom ? Math.round(baseCell * 1.9) : baseCell

  const usedSlots = new Set(pending.map((p) => p.slot))
  const rackTiles: RackSlot[] = order
    .filter((slot) => slot < rack.length && !usedSlots.has(slot))
    .map((slot) => ({ slot, letter: rack[slot] }))

  const pendingMap = useMemo(
    () => new Map<number, BoardTile>(pending.map((p) => [p.index, { letter: p.letter, blank: p.blank }])),
    [pending],
  )

  const lastMove = [...state.history].reverse().find((h) => h.type !== 'resign')
  const highlight = useMemo(
    () => new Set(lastMove?.type === 'play' ? (lastMove.indices ?? []) : []),
    [lastMove],
  )

  const preview = useMemo(
    () => (pending.length > 0 ? evaluatePlay(state, actor, pending, isWord) : null),
    [pending, state, actor],
  )

  function resetSelection() {
    setSelected(null)
    setConfirm(null)
    setError(null)
  }

  function pressRackTile(slot: number) {
    if (!myTurn) return
    setConfirm(null)
    setError(null)
    if (swapMode) {
      const next = new Set(swapSel)
      if (next.has(slot)) next.delete(slot)
      else next.add(slot)
      setSwapSel(next)
      return
    }
    setSelected(selected === slot ? null : slot)
  }

  function pressSquare(index: number) {
    if (!myTurn || swapMode) return
    setConfirm(null)
    setError(null)
    const existing = pending.find((p) => p.index === index)
    if (existing) {
      setPending(pending.filter((p) => p.index !== index))
      return
    }
    if (state.board[index] || selected === null) return
    const letter = rack[selected]
    if (letter === BLANK) {
      setBlankAt({ slot: selected, index })
      return
    }
    setPending([...pending, { slot: selected, index, letter, blank: false }])
    setSelected(null)
  }

  function chooseBlankLetter(letter: string) {
    if (!blankAt) return
    setPending([...pending, { slot: blankAt.slot, index: blankAt.index, letter, blank: true }])
    setBlankAt(null)
    setSelected(null)
  }

  function shuffle() {
    const next = [...order]
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[next[i], next[j]] = [next[j], next[i]]
    }
    setOrder(next)
  }

  async function send(move: Move) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function play() {
    if (!preview) return
    if (!preview.ok) {
      setError(preview.error)
      return
    }
    void send({ type: 'play', placements: pending.map(({ index, letter, blank }) => ({ index, letter, blank })) })
  }

  function confirmSwap() {
    if (swapSel.size === 0) return
    void send({ type: 'exchange', tiles: [...swapSel].map((s) => rack[s]) })
  }

  function pressPass() {
    if (confirm !== 'pass') return setConfirm('pass')
    void send({ type: 'pass' })
  }

  function pressResign() {
    if (confirm !== 'resign') return setConfirm('resign')
    void send({ type: 'resign' })
  }

  // ----- pass-and-play handoff screen -----
  if (!revealed) {
    return (
      <View style={styles.handoff}>
        <Text style={styles.handoffTitle}>{names[state.turn]}'s turn</Text>
        <Text style={styles.handoffSub}>
          Pass the phone to {names[state.turn]}.{'\n'}Tiles stay hidden until they tap below.
        </Text>
        {lastMove && <Text style={styles.handoffSub}>{describe(lastMove, names)}</Text>}
        <Pressable style={[styles.button, styles.primary, { paddingHorizontal: 32 }]} onPress={() => setRevealed(true)}>
          <Text style={styles.primaryText}>Show my tiles</Text>
        </Pressable>
      </View>
    )
  }

  const boardView = (
    <Board board={state.board} pending={pendingMap} highlight={highlight} cellSize={cellSize} onPressSquare={pressSquare} />
  )

  return (
    <View style={styles.container}>
      {/* Scoreboard */}
      <View style={styles.scores}>
        {[0, 1].map((p) => (
          <View key={p} style={[styles.scoreCard, state.status === 'active' && state.turn === p && styles.scoreCardActive]}>
            <Text style={styles.scoreName} numberOfLines={1}>
              {names[p]}
              {!isLocal && p === me ? ' (you)' : ''}
            </Text>
            <Text style={styles.scoreValue}>{state.scores[p]}</Text>
          </View>
        ))}
      </View>

      <View style={styles.statusRow}>
        <Text style={styles.statusText} numberOfLines={1}>
          {lastMove ? describe(lastMove, names) : `${names[state.turn]} goes first`}
        </Text>
        <Text style={styles.statusText}>{state.bag.length} in bag</Text>
      </View>

      {/* Board */}
      <View style={styles.boardArea}>
        {zoom ? (
          <ScrollView style={{ maxHeight: baseCell * BOARD_SIZE + 4 }} contentContainerStyle={{ alignItems: 'flex-start' }}>
            <ScrollView horizontal>{boardView}</ScrollView>
          </ScrollView>
        ) : (
          boardView
        )}
      </View>

      {/* Message line */}
      <View style={styles.messageRow}>
        {state.status === 'finished' ? (
          <Text style={styles.finished}>{finishedText(state, names)}</Text>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : swapMode ? (
          <Text style={styles.hint}>Tap tiles to swap, then Confirm.</Text>
        ) : preview ? (
          preview.ok ? (
            <Text style={styles.previewOk}>
              {preview.words.map((w) => w.word).join(', ')} · {preview.score} pts{preview.bonus ? ' (full rack +50!)' : ''}
            </Text>
          ) : (
            <Text style={styles.hint}>{preview.error}</Text>
          )
        ) : myTurn ? (
          <Text style={styles.hint}>
            {selected !== null ? 'Now tap a square on the board.' : 'Tap a tile, then a square.'}
          </Text>
        ) : (
          <Text style={styles.hint}>Waiting for {names[state.turn]}…</Text>
        )}
      </View>

      <Rack tiles={rackTiles} selected={swapMode ? swapSel : new Set(selected === null ? [] : [selected])} onPressTile={pressRackTile} />

      {/* Actions */}
      {state.status === 'finished' ? (
        <View style={styles.actions}>
          <Pressable style={[styles.button, styles.primary, styles.grow]} onPress={onRematch}>
            <Text style={styles.primaryText}>Rematch</Text>
          </Pressable>
        </View>
      ) : swapMode ? (
        <View style={styles.actions}>
          <Btn label="Cancel" onPress={() => { setSwapMode(false); setSwapSel(new Set()) }} />
          <Btn label={`Swap ${swapSel.size || ''}`.trim()} primary disabled={busy || swapSel.size === 0} onPress={confirmSwap} grow />
        </View>
      ) : (
        <View style={styles.actions}>
          <Btn label={pending.length ? 'Recall' : 'Shuffle'} onPress={() => (pending.length ? (setPending([]), resetSelection()) : shuffle())} />
          <Btn
            label="Swap"
            disabled={!myTurn || state.bag.length < RACK_SIZE}
            onPress={() => { setPending([]); resetSelection(); setSwapMode(true) }}
          />
          <Btn label={confirm === 'pass' ? 'Sure?' : 'Pass'} disabled={!myTurn || busy} onPress={pressPass} />
          <Btn
            label={busy ? '…' : preview?.ok ? `Play ${preview.score}` : 'Play'}
            primary
            grow
            disabled={!myTurn || busy || pending.length === 0}
            onPress={play}
          />
        </View>
      )}

      <View style={styles.footer}>
        <Pressable onPress={() => setZoom(!zoom)}>
          <Text style={styles.footerLink}>{zoom ? 'Fit board' : 'Zoom board'}</Text>
        </Pressable>
        {state.status === 'active' && (
          <Pressable onPress={pressResign}>
            <Text style={[styles.footerLink, confirm === 'resign' && { color: colors.danger }]}>
              {confirm === 'resign' ? 'Tap again to resign' : 'Resign'}
            </Text>
          </Pressable>
        )}
      </View>

      <Modal visible={!!blankAt} transparent animationType="fade" onRequestClose={() => setBlankAt(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Blank tile — pick a letter</Text>
            <View style={styles.letterGrid}>
              {ALPHABET.map((l) => (
                <Pressable key={l} style={styles.letterChoice} onPress={() => chooseBlankLetter(l)}>
                  <Text style={styles.letterChoiceText}>{l}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => setBlankAt(null)}>
              <Text style={styles.footerLink}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  )
}

function Btn({
  label,
  onPress,
  primary,
  disabled,
  grow,
}: {
  label: string
  onPress: () => void
  primary?: boolean
  disabled?: boolean
  grow?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, primary && styles.primary, grow && styles.grow, disabled && styles.disabled]}
    >
      <Text style={primary ? styles.primaryText : styles.buttonText}>{label}</Text>
    </Pressable>
  )
}

function describe(move: MoveRecord, names: string[]): string {
  const who = names[move.player]
  switch (move.type) {
    case 'play':
      return `${who} played ${move.words?.join(', ')} for ${move.score}`
    case 'exchange':
      return `${who} swapped ${move.tileCount} tile${move.tileCount === 1 ? '' : 's'}`
    case 'pass':
      return `${who} passed`
    case 'resign':
      return `${who} resigned`
  }
}

function finishedText(state: WordGameState, names: string[]): string {
  if (state.endReason === 'resigned') {
    const loser = state.winner === 0 ? 1 : 0
    return `${names[loser]} resigned — ${names[state.winner!]} wins!`
  }
  if (state.winner === null) return `It's a tie at ${state.scores[0]}!`
  return `${names[state.winner]} wins ${state.scores[state.winner]}–${state.scores[state.winner === 0 ? 1 : 0]}!`
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', paddingHorizontal: 8, gap: 6 },
  scores: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', maxWidth: 560, width: '100%', alignItems: 'stretch' },
  scoreCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  scoreCardActive: { borderColor: colors.accent },
  scoreName: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  scoreValue: { color: colors.text, fontSize: 26, fontWeight: '800' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 560, gap: 8 },
  statusText: { color: colors.textMuted, fontSize: 12, flexShrink: 1 },
  boardArea: { alignItems: 'center' },
  messageRow: { minHeight: 20, justifyContent: 'center', paddingHorizontal: 8 },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  previewOk: { color: colors.accent, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  finished: { color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 560 },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  grow: { flex: 1 },
  disabled: { opacity: 0.4 },
  buttonText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 560, paddingHorizontal: 4 },
  footerLink: { color: colors.textMuted, fontSize: 13, paddingVertical: 6 },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  handoffSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 12, alignItems: 'center', maxWidth: 360 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  letterGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  letterChoice: {
    width: 40,
    height: 40,
    borderRadius: 6,
    backgroundColor: colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterChoiceText: { fontSize: 18, fontWeight: '800', color: colors.tileText },
})
