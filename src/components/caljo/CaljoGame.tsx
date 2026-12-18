import { useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import {
  COLS,
  ROWS,
  setupPending,
  visibleSum,
  faceUpCount,
  type CaljoMove,
  type CaljoRecord,
  type CaljoState,
  type Grid,
  type PlayerIndex,
} from '../../games/caljo/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'
import { playSound, preloadSounds } from '../../lib/sounds'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'
import { useNewMoves } from '../useNewMoves'

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: CaljoMove) => Promise<void>
  onRematch: () => void
}

const GLOW = '#F2B705'
const BACK = '#3B3355'
// Round summaries already closed on this device, and the turn each game was last shown at.
const dismissed = new Set<string>()
const seenTurn = new Map<string, number>()

/** Card color by value band. */
export function cardColor(v: number): string {
  if (v < 0) return '#6C4FB0'
  if (v === 0) return '#3F9A9C'
  if (v <= 4) return '#4C9A52'
  if (v <= 8) return '#D9982A'
  return '#D2553F'
}

/** One card: face up (value), face down (back), or an empty spot where a column was cleared. */
function CCard({
  slot,
  value,
  w,
  glow,
  target,
  onPress,
  label,
}: {
  slot?: { value: number; up: boolean } | null
  value?: number
  w: number
  glow?: boolean
  target?: boolean
  onPress?: () => void
  label?: string
}) {
  const h = Math.round(w * 1.32)
  const v = value ?? (slot?.up ? slot.value : undefined)
  const empty = value === undefined && slot === null
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={label}
      style={[
        styles.card,
        { width: w, height: h, borderRadius: Math.max(4, w * 0.12) },
        empty ? styles.empty : { backgroundColor: v === undefined ? BACK : cardColor(v) },
        target && styles.target,
        glow && styles.glow,
      ]}
    >
      {empty ? null : v === undefined ? (
        <View style={[styles.backInner, { borderRadius: Math.max(3, w * 0.09) }]}>
          <Text style={[styles.backText, { fontSize: w * 0.36 }]}>C</Text>
        </View>
      ) : (
        <View style={[styles.face, { width: w * 0.72, height: w * 0.72, borderRadius: w }]}>
          <Text style={[styles.faceText, { fontSize: w * (String(v).length > 1 ? 0.36 : 0.44), color: cardColor(v) }]}>{v}</Text>
        </View>
      )}
    </Pressable>
  )
}

function CardGrid({
  grid,
  w,
  gap,
  glowSlot,
  canTap,
  onTap,
  who,
}: {
  grid: Grid
  w: number
  gap: number
  glowSlot?: number
  canTap?: (i: number) => boolean
  onTap?: (i: number) => void
  who: string
}) {
  return (
    <View style={{ gap }}>
      {[...Array(ROWS).keys()].map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap }}>
          {[...Array(COLS).keys()].map((c) => {
            const i = r * COLS + c
            const tappable = !!canTap?.(i)
            return (
              <CCard
                key={c}
                slot={grid[i]}
                w={w}
                glow={glowSlot === i}
                target={tappable}
                onPress={tappable ? () => onTap?.(i) : undefined}
                label={`${who} card ${i}${grid[i] ? (grid[i]!.up ? ` ${grid[i]!.value}` : ' face down') : ' cleared'}`}
              />
            )
          })}
        </View>
      ))}
    </View>
  )
}

/** "Callie drew a 10, discarded it, and flipped a 4." */
function describeTurn(history: CaljoRecord[], player: PlayerIndex, name: string): string | undefined {
  let start = -1
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i]
    if (h.player === player && h.type === 'draw') {
      start = i
      break
    }
    if (h.type === 'round') break
  }
  if (start === -1) return undefined
  const turn = history.slice(start).filter((h) => h.player === player)
  const draw = turn[0]
  const swap = turn.find((h) => h.type === 'swap')
  const flip = turn.find((h) => h.type === 'flip')
  const clear = turn.find((h) => h.type === 'clear')
  let text =
    draw.from === 'discard'
      ? `${name} took the ${draw.value} from the discard pile and swapped it in`
      : swap
        ? `${name} drew a ${draw.value} and swapped it in`
        : `${name} drew a ${draw.value}, discarded it${flip ? `, and flipped a ${flip.value}` : ''}`
  if (clear) text += ` — and cleared a column of ${clear.value}s!`
  return text + (clear ? '' : '.')
}

export default function CaljoGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as CaljoState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const isLocal = me === null
  const active = state.status === 'active'
  const setup = active && state.phase === 'setup'
  const pending = setupPending(state)
  // Pass-and-play: whoever needs to act sits at the bottom (nothing here is secret from the other player).
  const actor: PlayerIndex = me ?? (setup ? (pending[0] ?? state.turn) : state.turn)
  const opponent: PlayerIndex = actor === 0 ? 1 : 0
  const myTurn = active && (setup ? pending.includes(actor) : state.turn === actor)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)

  const lastResult = state.results.at(-1)
  const resultKey = `${game.id}:${lastResult?.round}`
  const [showResult, setShowResult] = useState(
    !!lastResult && !dismissed.has(resultKey) && (state.status === 'finished' ? state.endReason !== 'resigned' : setup),
  )
  function closeSummary() {
    dismissed.add(resultKey)
    setShowResult(false)
  }

  // This round's history, and the last card each player changed (highlighted).
  const roundHistory = useMemo(() => {
    const start = state.history.map((h) => h.type).lastIndexOf('round')
    return state.history.slice(start + 1)
  }, [state.history])
  const lastSlot = ([0, 1] as PlayerIndex[]).map(
    (p) => [...roundHistory].reverse().find((h) => h.player === p && (h.type === 'swap' || h.type === 'flip') && !setup)?.slot,
  )

  // Online: "Your turn!" pop-up when the turn changed since this game was last on screen.
  const [toast, setToast] = useState<{ title: string; sub?: string } | null>(() => {
    const prev = seenTurn.get(game.id)
    if (isLocal || prev === undefined || prev === state.turnNumber || !active || setup || showResult) return null
    return myTurn ? { title: 'Your turn!', sub: describeTurn(roundHistory, opponent, names[opponent]) } : null
  })
  useEffect(() => {
    seenTurn.set(game.id, state.turnNumber)
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const prevCount = useNewMoves(game.id, state.history.length)
  useEffect(() => {
    preloadSounds(['card', 'chime', 'fanfare'])
    if (prevCount === null) return
    const fresh = state.history.slice(prevCount)
    if (state.status === 'finished') playSound('fanfare')
    else if (fresh.some((h) => h.type === 'round' || h.type === 'clear')) playSound('chime')
    else playSound('card')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function send(move: CaljoMove) {
    setBusy(true)
    setError(null)
    setArmed(false)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const { width } = useWindowDimensions()
  const inner = Math.min(width, 520) - 24
  const gap = 8
  const myW = Math.min(76, Math.floor((inner - 3 * gap) / 4))
  const theirW = Math.floor(myW * 0.52)
  const pileW = Math.floor(myW * 0.85)

  const myGrid = state.grids[actor]
  const theirGrid = state.grids[opponent]
  const phase = state.phase
  const holding = state.held !== null && phase === 'place'
  const canDraw = myTurn && phase === 'draw' && !busy
  const canTap = (i: number): boolean => {
    if (!myTurn || busy) return false
    const s = myGrid[i]
    if (!s) return false
    if (setup || phase === 'flip') return !s.up
    return phase === 'place'
  }
  const tap = (i: number) => (phase === 'place' ? send({ type: 'swap', slot: i }) : send({ type: 'flip', slot: i }))

  const lastTurnFor = state.finisher !== null && active && !setup ? (state.finisher === 0 ? 1 : 0) : null
  let message: string
  if (state.status === 'finished') {
    message =
      state.endReason === 'resigned'
        ? `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
        : state.winner === null
          ? `It's a tie at ${state.totals[0]}!`
          : `${names[state.winner]} wins with ${state.totals[state.winner]} to ${state.totals[state.winner === 0 ? 1 : 0]}!`
  } else if (error) message = error
  else if (setup) {
    const left = 2 - faceUpCount(myGrid)
    message = myTurn
      ? `${isLocal ? names[actor] + ': f' : 'F'}lip ${left === 2 ? 'two' : 'one more'} of your cards.`
      : `Waiting for ${names[opponent]} to flip their cards…`
  } else if (!myTurn) message = holding ? `${names[state.turn]} is deciding where to put the ${state.held}…` : `Waiting for ${names[state.turn]}…`
  else if (phase === 'draw') message = `${isLocal ? names[actor] + ': d' : 'D'}raw from the deck, or take the ${state.discard.at(-1)} from the discard pile.`
  else if (phase === 'place')
    message =
      state.heldFrom === 'deck'
        ? `You drew a ${state.held}. Tap one of your cards to swap it, or discard it.`
        : `Tap one of your cards to swap the ${state.held} in.`
  else message = 'Now flip one of your face-down cards.'

  const summaryModal = lastResult && (
    <Modal visible={showResult} transparent animationType="fade" onRequestClose={closeSummary}>
      <View style={styles.modalBackdrop}>
        <ScrollView contentContainerStyle={styles.modal}>
          <Text style={styles.modalTitle}>{state.status === 'finished' ? 'Game over' : `Round ${lastResult.round} results`}</Text>
          {([0, 1] as PlayerIndex[]).map((p) => (
            <View key={p} style={{ alignItems: 'center', gap: 6 }}>
              <Text style={styles.modalName}>
                {names[p]}
                {lastResult.finisher === p ? ' · ended the round' : ''}
              </Text>
              <CardGrid grid={lastResult.grids[p]} w={30} gap={4} who={names[p]} />
              <Text style={styles.modalScore}>
                {lastResult.raw[p]} pts
                {lastResult.doubled && lastResult.finisher === p ? ` × 2 = ${lastResult.score[p]} (not the lowest — doubled!)` : ''}
              </Text>
            </View>
          ))}
          <View style={styles.totals}>
            <Text style={styles.totalsHead}>Totals{state.quick ? '' : ` · game ends at ${state.target}`}</Text>
            {([0, 1] as PlayerIndex[]).map((p) => (
              <Text key={p} style={styles.totalsRow}>
                {names[p]}: {state.totals[p]}
              </Text>
            ))}
            {state.status === 'finished' && <Text style={[styles.totalsRow, { fontWeight: '800', marginTop: 4 }]}>{message}</Text>}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
            {state.status === 'finished' && <GameButton label="Rematch" onPress={() => { closeSummary(); onRematch() }} />}
            <GameButton label={state.status === 'finished' ? 'Close' : `Start round ${state.round}`} primary onPress={closeSummary} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  )

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[gameStyles.container, { paddingBottom: 24 }]}>
        <PlayerBar
          names={names}
          me={me}
          turn={setup ? actor : state.turn}
          active={active && !(setup && !isLocal && !myTurn)}
          markers={[<Text key={0}>🃏</Text>, <Text key={1}>🃏</Text>]}
          values={state.totals.map((t) => `${t} pts`)}
          subs={([0, 1] as PlayerIndex[]).map((p) => `${state.quick ? 'Quick game' : `Round ${state.round}`} · showing ${visibleSum(state.grids[p])}`)}
        />

        <Text style={styles.label}>
          {names[opponent]}'s cards · showing {visibleSum(theirGrid)}
          {lastTurnFor === actor ? ' · all face up!' : ''}
        </Text>
        <CardGrid grid={theirGrid} w={theirW} gap={4} glowSlot={lastSlot[opponent]} who={names[opponent]} />

        <View style={styles.middle}>
          <View style={styles.pileBox}>
            <CCard
              w={pileW}
              slot={{ value: 0, up: false }}
              target={canDraw}
              onPress={canDraw ? () => send({ type: 'draw', from: 'deck' }) : undefined}
              label="deck"
            />
            <Text style={styles.pileLabel}>Deck · {state.deck.length}</Text>
          </View>
          <View style={styles.pileBox}>
            {state.discard.length > 0 ? (
              <CCard
                w={pileW}
                value={state.discard.at(-1)!}
                target={canDraw}
                onPress={canDraw ? () => send({ type: 'draw', from: 'discard' }) : undefined}
                label={`discard ${state.discard.at(-1)}`}
              />
            ) : (
              <CCard w={pileW} slot={null} />
            )}
            <Text style={styles.pileLabel}>Discard</Text>
          </View>
          <View style={styles.pileBox}>
            {holding ? <CCard w={pileW} value={state.held!} glow label={`holding ${state.held}`} /> : <View style={{ width: pileW, height: Math.round(pileW * 1.32) }} />}
            <Text style={styles.pileLabel}>{holding ? (state.turn === actor ? 'You drew' : `${names[state.turn]} drew`) : ' '}</Text>
          </View>
        </View>

        {lastTurnFor !== null && (
          <Text style={styles.lastTurn}>
            {names[state.finisher!]} has every card face up — {lastTurnFor === actor ? 'this is your last turn!' : `${names[lastTurnFor]} gets one last turn.`}
          </Text>
        )}
        <Text style={[gameStyles.message, error && gameStyles.error, state.status === 'finished' && gameStyles.finished]}>{message}</Text>

        <CardGrid grid={myGrid} w={myW} gap={gap} glowSlot={lastSlot[actor]} canTap={canTap} onTap={tap} who={isLocal ? names[actor] : 'my'} />
        <Text style={styles.label}>
          {isLocal ? `${names[actor]}'s cards` : 'Your cards'} · showing {visibleSum(myGrid)}
        </Text>

        <View style={gameStyles.actions}>
          {state.status === 'finished' ? (
            <GameButton label="Rematch" primary onPress={onRematch} />
          ) : myTurn && holding && state.heldFrom === 'deck' ? (
            <GameButton label={`Discard the ${state.held}`} onPress={() => send({ type: 'discard' })} disabled={busy} />
          ) : null}
        </View>

        {active && (
          <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
            <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
          </View>
        )}
      </ScrollView>

      {toast && (
        <Pressable style={styles.toastWrap} onPress={() => setToast(null)}>
          <View style={styles.toast}>
            <Text style={styles.toastTitle}>{toast.title}</Text>
            {toast.sub && <Text style={styles.toastSub}>{toast.sub}</Text>}
          </View>
        </Pressable>
      )}
      {summaryModal}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(0,0,0,0.15)' },
  empty: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: colors.border },
  target: { borderColor: colors.accent, borderWidth: 3 },
  glow: { borderColor: GLOW, borderWidth: 3, shadowColor: GLOW, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  backInner: { position: 'absolute', top: '10%', bottom: '10%', left: '12%', right: '12%', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  backText: { color: 'rgba(255,255,255,0.55)', fontWeight: '900', fontStyle: 'italic' },
  face: { backgroundColor: '#FFFDF6', alignItems: 'center', justifyContent: 'center' },
  faceText: { fontWeight: '900' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  middle: { flexDirection: 'row', gap: 18, alignItems: 'flex-start', marginVertical: 4 },
  pileBox: { alignItems: 'center', gap: 4 },
  pileLabel: { color: colors.textMuted, fontSize: 12 },
  lastTurn: { color: colors.danger, fontWeight: '700', fontSize: 13, textAlign: 'center' },
  toastWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  toast: { backgroundColor: 'rgba(28,28,28,0.92)', borderRadius: 16, paddingVertical: 18, paddingHorizontal: 22, maxWidth: 320, gap: 6, alignItems: 'center' },
  toastTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  toastSub: { color: '#eee', fontSize: 14, textAlign: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: colors.surface, borderRadius: 16, padding: 18, gap: 14, alignItems: 'center', maxWidth: 420, alignSelf: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  modalName: { fontSize: 15, fontWeight: '700', color: colors.text },
  modalScore: { fontSize: 14, color: colors.text, textAlign: 'center' },
  totals: { alignSelf: 'stretch', borderTopWidth: 1, borderColor: colors.border, paddingTop: 10, gap: 2 },
  totalsHead: { color: colors.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  totalsRow: { color: colors.text, fontSize: 15 },
})
