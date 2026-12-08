import { useEffect, useMemo, useState } from 'react'
import { useNewMoves } from '../useNewMoves'
import { playSound, preloadSounds } from '../../lib/sounds'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  TARGET,
  arrangeLayoff,
  arrangeMeld,
  cardName,
  handPoints,
  meldPoints,
  isJoker,
  rankOf,
  type Meld,
  type RummyRecord,
  type PlayerIndex,
  type RummyMove,
  type RummyState,
} from '../../games/rummy/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'
import { CARD_W, CardBack, Hand, PlayingCard } from '../cards/PlayingCard'
import { useTurnReveal } from '../cards/useTurnReveal'

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: RummyMove) => Promise<void>
  onRematch: () => void
}

const SUIT_ORDER = 'SHCD'
const dismissedRounds = new Set<string>()
// Turn each game was last shown at on this device (for the "your turn" pop-up).
const seenTurn = new Map<string, number>()

// Hand sort order: remembered until changed, across games and app restarts.
const SORT_KEY = 'twoplayergames.rummySort'
let sortBySuit: boolean = (() => {
  try {
    return globalThis.localStorage?.getItem(SORT_KEY) !== 'rank'
  } catch {
    return true
  }
})()
function rememberSort(bySuit: boolean) {
  sortBySuit = bySuit
  try {
    globalThis.localStorage?.setItem(SORT_KEY, bySuit ? 'suit' : 'rank')
  } catch {
    // ignore
  }
}

function sortHand(cards: string[], bySuit: boolean): string[] {
  return [...cards].sort((a, b) => {
    if (isJoker(a) || isJoker(b)) return isJoker(a) === isJoker(b) ? a.localeCompare(b) : isJoker(a) ? 1 : -1
    const ra = rankOf(a)
    const rb = rankOf(b)
    const sa = SUIT_ORDER.indexOf(a[1])
    const sb = SUIT_ORDER.indexOf(b[1])
    return bySuit ? sa - sb || ra - rb : ra - rb || sa - sb
  })
}

export default function RummyGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as RummyState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const opponent: PlayerIndex = actor === 0 ? 1 : 0
  const isLocal = me === null
  const myTurn = state.status === 'active' && state.turn === actor

  const [revealed, reveal] = useTurnReveal(game.id, state.turnNumber, isLocal && state.status === 'active')
  const [selected, setSelected] = useState<string[]>([])
  const [target, setTarget] = useState<number | null>(null)
  const [pickIndex, setPickIndex] = useState<number | null>(null)
  const [bySuit, setBySuit] = useState(sortBySuit)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)
  const roundKey = `${game.id}:${state.lastRound?.round}`
  const [showRound, setShowRound] = useState(!!state.lastRound && state.endReason !== 'resigned' && !dismissedRounds.has(roundKey))

  // "Callie drew from the stock and discarded the K♣. Your turn!" -- online games only.
  const [turnPopup, setTurnPopup] = useState<string | null>(() => {
    const prev = seenTurn.get(game.id)
    if (isLocal || prev === undefined || prev === state.turnNumber || !myTurn || state.phase !== 'draw') return null
    if (state.history.at(-1)?.type === 'round') return null // the round summary covers it
    return describeTurn(state.history, opponent, names[opponent])
  })
  // Sounds for moves made since this screen was last shown.
  const prevCount = useNewMoves(game.id, state.history.length)
  useEffect(() => {
    preloadSounds(['card', 'chime', 'fanfare'])
    if (prevCount === null) return
    const fresh = state.history.slice(prevCount)
    if (fresh.some((h) => h.type === 'round')) playSound('fanfare')
    else if (fresh.some((h) => h.type === 'meld' || h.type === 'layoff')) playSound('chime')
    else playSound('card')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    seenTurn.set(game.id, state.turnNumber)
    if (!turnPopup) return
    const t = setTimeout(() => setTurnPopup(null), 1000)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const hand = useMemo(() => sortHand(state.hands[actor], bySuit), [state.hands, actor, bySuit])
  const targetMeld = state.melds.find((m) => m.id === target) ?? null
  const lastDiscardBy = state.history.filter((h) => h.type === 'discard').at(-1)?.player

  async function send(move: RummyMove) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function toggle(card: string) {
    setError(null)
    setArmed(false)
    setSelected((s) => (s.includes(card) ? s.filter((c) => c !== card) : [...s, card]))
  }

  const summary = showRound && state.lastRound && (
    <RoundSummaryModal
      state={state}
      names={names}
      me={isLocal ? null : actor}
      onClose={() => {
        dismissedRounds.add(roundKey)
        setShowRound(false)
      }}
    />
  )

  // ----- pass-and-play handoff -----
  if (!revealed) {
    const last = state.history.filter((h) => h.type === 'discard').at(-1)
    return (
      <View style={styles.handoff}>
        <Text style={styles.handoffTitle}>{names[state.turn]}'s turn</Text>
        <Text style={styles.handoffSub}>Pass the phone to {names[state.turn]}. Cards stay hidden until they tap below.</Text>
        {last && <Text style={styles.handoffSub}>{names[last.player]} discarded the {cardName(last.cards![0])}.</Text>}
        <View style={{ flexDirection: 'row', width: 220 }}>
          <GameButton label="Show my cards" primary onPress={reveal} />
        </View>
        {summary}
      </View>
    )
  }

  const canMeld = myTurn && state.phase === 'play' && selected.length >= 3 && !!arrangeMeld(selected) && selected.length < hand.length
  const canLayoff = myTurn && state.phase === 'play' && !!targetMeld && selected.length > 0 && !!arrangeLayoff(targetMeld, selected) && selected.length < hand.length
  const canDiscard = myTurn && state.phase === 'play' && selected.length === 1
  const lastMove = state.history[state.history.length - 1]
  const canUndo = myTurn && state.phase === 'play' && lastMove?.player === actor && (lastMove.type === 'meld' || lastMove.type === 'layoff')

  let message: string
  if (state.status === 'finished') {
    message =
      state.endReason === 'resigned'
        ? `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
        : state.winner === null
          ? `It's a tie at ${state.totals[0]}!`
          : `${names[state.winner]} wins ${state.totals[state.winner]} to ${state.totals[state.winner === 0 ? 1 : 0]}!`
  } else if (error) message = error
  else if (!myTurn) message = `Waiting for ${names[state.turn]}…`
  else if (state.phase === 'draw') {
    message =
      pickIndex !== null
        ? pickIndex < state.discard.length - 1
          ? `Take ${state.discard.length - pickIndex} cards? You must meld the ${cardName(state.discard[pickIndex])} this turn.`
          : `Take the ${cardName(state.discard[pickIndex])}?`
        : 'Draw: tap the stock, or a card in the discard pile.'
  } else if (state.mustMeld) message = `You must meld the ${cardName(state.mustMeld)} before discarding.`
  else if (targetMeld) message = selected.length ? (canLayoff ? 'Tap Lay off to add your cards.' : "Those cards don't fit that meld.") : 'Select cards to add to that meld.'
  else if (selected.length >= 3) message = canMeld ? 'Tap Meld to lay these down.' : "That's not a valid set or run."
  else message = 'Select cards to meld, tap a meld to lay off, or select one card to discard.'

  const meldRow = (m: Meld) => {
    return (
      <Pressable
        key={m.id}
        onPress={() => {
          if (!myTurn || state.phase !== 'play') return
          setTarget(target === m.id ? null : m.id)
          setError(null)
        }}
        style={[styles.meld, target === m.id && styles.meldTarget]}
        accessibilityLabel={`meld ${m.id}`}
      >
        <View style={{ flexDirection: 'row' }}>
          {m.cards.map((c, i) => (
            <View key={c.card} style={{ marginLeft: i === 0 ? 0 : -CARD_W * 0.62 * 0.45 }}>
              <PlayingCard card={c.card} scale={0.62} mustPlay={c.turn === state.turnNumber} drawn={c.turn === state.turnNumber - 1} />
            </View>
          ))}
        </View>
      </Pressable>
    )
  }

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={[gameStyles.container, { paddingBottom: 24 }]}>
      <PlayerBar
        names={names}
        me={me}
        turn={state.turn}
        active={state.status === 'active'}
        markers={[<Text key={0}>🃏</Text>, <Text key={1}>🃏</Text>]}
        values={state.totals.map((t) => `${t} pts`)}
        subs={[0, 1].map((p) => `${state.hands[p].length} cards · first to ${TARGET}`)}
      />

      {/* Table */}
      <View style={styles.tableHeader}>
        <Text style={styles.label}>Table{state.melds.length === 0 ? ' — no melds yet' : ''}</Text>
        {state.melds.length > 0 && (
          <View style={styles.legend}>
            <View style={[styles.swatch, { backgroundColor: '#C9F2D3', borderColor: '#1E9A4B' }]} />
            <Text style={styles.legendText}>this turn</Text>
            <View style={[styles.swatch, { backgroundColor: '#FFF1A8', borderColor: '#E0A800' }]} />
            <Text style={styles.legendText}>last turn</Text>
          </View>
        )}
      </View>
      <View style={styles.melds}>{state.melds.map(meldRow)}</View>

      {/* Stock and discard pile */}
      <View style={styles.piles}>
        <Pressable
          disabled={!myTurn || state.phase !== 'draw' || busy}
          onPress={() => send({ type: 'draw', from: 'stock' })}
          accessibilityLabel="stock"
        >
          <CardBack label={String(state.deck.length)} />
          <Text style={styles.pileLabel}>Stock</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingTop: 6 }}>
            {state.discard.map((c, i) => (
              <View key={c + i} style={{ marginLeft: i === 0 ? 0 : -18 }}>
                <PlayingCard
                  card={c}
                  highlight={(pickIndex !== null && i >= pickIndex) || (i === state.discard.length - 1 && lastDiscardBy === opponent)}
                  onPress={myTurn && state.phase === 'draw' ? () => setPickIndex(pickIndex === i ? null : i) : undefined}
                />
              </View>
            ))}
          </ScrollView>
          <Text style={styles.pileLabel}>Discard pile ({state.discard.length})</Text>
        </View>
      </View>

      <Text style={[gameStyles.message, error && gameStyles.error, state.status === 'finished' && gameStyles.finished]}>{message}</Text>

      {/* Actions */}
      {state.status === 'finished' ? (
        <View style={gameStyles.actions}>
          <GameButton label="Rematch" primary onPress={onRematch} />
        </View>
      ) : myTurn && state.phase === 'draw' ? (
        pickIndex !== null && (
          <View style={gameStyles.actions}>
            <GameButton label="Cancel" onPress={() => setPickIndex(null)} />
            <GameButton label={busy ? '…' : 'Take'} primary disabled={busy} onPress={() => send({ type: 'draw', from: 'discard', index: pickIndex })} />
          </View>
        )
      ) : (
        myTurn && (
          <View style={{ gap: 8, alignSelf: 'stretch', alignItems: 'center' }}>
          {canUndo && (
            <View style={[gameStyles.actions, { maxWidth: 260 }]}>
              <GameButton
                label={busy ? '…' : `↩ Undo ${lastMove.type === 'meld' ? 'meld' : 'lay-off'} (${(lastMove.cards ?? []).map(cardName).join(' ')})`}
                disabled={busy}
                onPress={() => send({ type: 'undo' })}
              />
            </View>
          )}
          <View style={gameStyles.actions}>
            <GameButton label="Meld" disabled={!canMeld || busy} onPress={() => send({ type: 'meld', cards: selected })} />
            <GameButton
              label="Lay off"
              disabled={!canLayoff || busy}
              onPress={() => targetMeld && send({ type: 'layoff', meldId: targetMeld.id, cards: selected })}
            />
            <GameButton label="Discard" primary disabled={!canDiscard || busy} onPress={() => send({ type: 'discard', card: selected[0] })} />
          </View>
          </View>
        )
      )}

      {/* Hand */}
      <View style={styles.handHeader}>
        <Text style={styles.label}>
          Your hand · {hand.length} cards · {hand.reduce((s, c) => s + handPoints(c), 0)} pts if caught
        </Text>
        <Pressable
          onPress={() => {
            rememberSort(!bySuit)
            setBySuit(!bySuit)
          }}
        >
          <Text style={styles.sortLink}>Sort by {bySuit ? 'rank' : 'suit'}</Text>
        </Pressable>
      </View>
      <Hand
        cards={hand}
        cardWidth={CARD_W * 1.15}
        maxWidth={520}
        render={(c) => <PlayingCard card={c} scale={1.15} selected={selected.includes(c)} mustPlay={myTurn && c === state.mustMeld} drawn={myTurn && !!state.justDrawn?.includes(c)} onPress={() => toggle(c)} />}
      />
      <Text style={styles.opponentNote}>{names[opponent]} holds {state.hands[opponent].length} cards.</Text>

      {state.status === 'active' && <RoundTally state={state} player={actor} />}

      {state.status === 'active' && (
        <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
          <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
        </View>
      )}
    </ScrollView>
      {summary}
      <Modal visible={!!turnPopup} transparent animationType="fade" onRequestClose={() => setTurnPopup(null)}>
        <Pressable style={styles.popupBackdrop} onPress={() => setTurnPopup(null)}>
          <View style={styles.popup}>
            <Text style={styles.popupText}>{turnPopup}</Text>
            <Text style={styles.popupTitle}>Your turn!</Text>
          </View>
        </Pressable>
      </Modal>
    </View>
  )
}

/** End-of-round summary: the score, the final table, and both final hands, before the next deal. */
function RoundSummaryModal({
  state,
  names,
  me,
  onClose,
}: {
  state: RummyState
  names: string[]
  me: PlayerIndex | null
  onClose: () => void
}) {
  const r = state.lastRound!
  const finished = state.status === 'finished'
  const label = (p: number) => (me === null ? names[p] : p === me ? 'You' : names[p])
  const title = finished
    ? state.endReason === 'resigned'
      ? 'Game over'
      : state.winner === null
        ? "Game over — it's a tie!"
        : `Game over — ${names[state.winner]} wins!`
    : `Round ${r.round} complete`
  const how = r.wentOut !== null ? `${label(r.wentOut)} went out${r.lastDiscard ? ` by discarding the ${cardName(r.lastDiscard)}` : ''}.` : 'The stock ran out.'
  const order: PlayerIndex[] = me === 1 ? [1, 0] : [0, 1]
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.summaryBackdrop}>
        <View style={styles.summaryCard}>
          <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
            <Text style={styles.summaryTitle}>{title}</Text>
            <Text style={styles.summarySub}>{how}</Text>

            <View style={styles.scoreTable}>
              <View style={styles.scoreRow}>
                <Text style={[styles.scoreHead, { flex: 1.3, textAlign: 'left' }]}>Round {r.round}</Text>
                {['Melded', 'In hand', 'Round', 'Total'].map((h) => (
                  <Text key={h} style={styles.scoreHead}>
                    {h}
                  </Text>
                ))}
              </View>
              {order.map((p) => (
                <View key={p} style={styles.scoreRow}>
                  <Text style={[styles.scoreCell, { flex: 1.3, textAlign: 'left', fontWeight: '700' }]} numberOfLines={1}>
                    {label(p)}
                  </Text>
                  <Text style={styles.scoreCell}>{r.melded[p]}</Text>
                  <Text style={[styles.scoreCell, r.inHand[p] > 0 && { color: colors.danger }]}>−{r.inHand[p]}</Text>
                  <Text style={[styles.scoreCell, { fontWeight: '800', color: r.score[p] < 0 ? colors.danger : colors.accent }]}>
                    {r.score[p] > 0 ? '+' : ''}
                    {r.score[p]}
                  </Text>
                  <Text style={[styles.scoreCell, { fontWeight: '800' }]}>{state.totals[p]}</Text>
                </View>
              ))}
            </View>

            <View style={styles.tableHeader}>
              <Text style={styles.label}>Final table</Text>
              <View style={styles.legend}>
                <View style={[styles.swatch, { backgroundColor: '#C9F2D3', borderColor: '#1E9A4B' }]} />
                <Text style={styles.legendText}>{label(order[0])}</Text>
                <View style={[styles.swatch, { backgroundColor: '#FFF1A8', borderColor: '#E0A800' }]} />
                <Text style={styles.legendText}>{label(order[1])}</Text>
              </View>
            </View>
            {(r.melds ?? []).length === 0 ? (
              <Text style={styles.summarySub}>No melds were laid down.</Text>
            ) : (
              <View style={styles.melds}>
                {(r.melds ?? []).map((m) => (
                  <View key={m.id} style={styles.meld}>
                    <View style={{ flexDirection: 'row' }}>
                      {m.cards.map((c, i) => (
                        <View key={c.card} style={{ marginLeft: i === 0 ? 0 : -CARD_W * 0.62 * 0.45 }}>
                          <PlayingCard card={c.card} scale={0.62} mustPlay={c.owner === order[0]} drawn={c.owner === order[1]} />
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {finished && (state.roundScores ?? []).length > 1 && (
              <View style={styles.scoreTable}>
                <View style={styles.scoreRow}>
                  <Text style={[styles.scoreHead, { flex: 1.3, textAlign: 'left' }]}>Round by round</Text>
                  {order.map((p) => (
                    <Text key={p} style={styles.scoreHead}>
                      {label(p)}
                    </Text>
                  ))}
                </View>
                {state.roundScores!.map((rs) => (
                  <View key={rs.round} style={styles.scoreRow}>
                    <Text style={[styles.scoreCell, { flex: 1.3, textAlign: 'left' }]}>Round {rs.round}</Text>
                    {order.map((p) => (
                      <Text key={p} style={[styles.scoreCell, rs.score[p] < 0 && { color: colors.danger }]}>
                        {rs.score[p] > 0 ? '+' : ''}
                        {rs.score[p]}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            )}

            {order.map((p) => {
              const hand = r.hands?.[p] ?? []
              return (
                <View key={p} style={{ gap: 6 }}>
                  <Text style={styles.label}>
                    {me !== null && p === me ? 'Your final hand' : `${names[p]}'s final hand`} · {hand.length ? `−${r.inHand[p]} pts` : 'empty'}
                  </Text>
                  {hand.length > 0 && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                      {sortHand(hand, true).map((c) => (
                        <PlayingCard key={c} card={c} scale={0.72} />
                      ))}
                    </View>
                  )}
                </View>
              )
            })}
          </ScrollView>
          <View style={{ padding: 16, paddingTop: 0 }}>
            <GameButton label={finished ? 'Close' : `Deal round ${state.round}`} primary onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  )
}

/** Points you've laid down this round, minus what's in your hand. */
function RoundTally({ state, player }: { state: RummyState; player: PlayerIndex }) {
  let played = 0
  for (const m of state.melds) for (const c of m.cards) if (c.owner === player) played += meldPoints(c.card, c.rank, m.kind)
  const inHand = state.hands[player].reduce((s, c) => s + handPoints(c), 0)
  const total = played - inHand
  return (
    <View style={styles.tally}>
      <View style={styles.tallyCell}>
        <Text style={styles.tallyLabel}>Played</Text>
        <Text style={styles.tallyValue}>{played}</Text>
      </View>
      <Text style={styles.tallyOp}>−</Text>
      <View style={styles.tallyCell}>
        <Text style={styles.tallyLabel}>In hand</Text>
        <Text style={styles.tallyValue}>{inHand}</Text>
      </View>
      <Text style={styles.tallyOp}>=</Text>
      <View style={styles.tallyCell}>
        <Text style={styles.tallyLabel}>Round total</Text>
        <Text style={[styles.tallyValue, { color: total < 0 ? colors.danger : colors.accent }]}>
          {total > 0 ? '+' : ''}
          {total}
        </Text>
      </View>
    </View>
  )
}

/** What the opponent did on their last turn, e.g. "Callie drew from the stock and discarded the K♣." */
function describeTurn(history: RummyRecord[], player: PlayerIndex, name: string): string {
  const turn: RummyRecord[] = []
  for (let i = history.length - 1; i >= 0 && history[i].player === player && history[i].type !== 'round'; i--) turn.unshift(history[i])
  const parts: string[] = []
  for (const h of turn) {
    const cards = (h.cards ?? []).map(cardName).join(' ')
    if (h.type === 'draw') parts.push(h.from === 'stock' ? 'drew from the stock' : `took ${cards} from the discard pile`)
    else if (h.type === 'meld') parts.push(`melded ${cards}`)
    else if (h.type === 'layoff') parts.push(`laid off ${cards}`)
    else if (h.type === 'discard') parts.push(`discarded the ${cards}`)
  }
  if (parts.length === 0) return `${name} finished their turn.`
  const last = parts.pop()!
  return `${name} ${parts.length ? parts.join(', ') + ' and ' : ''}${last}.`
}

const styles = StyleSheet.create({
  label: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', color: colors.textMuted },
  tableHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  swatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 1.5 },
  legendText: { fontSize: 12, color: colors.textMuted, marginRight: 4 },
  melds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'stretch' },
  meld: { padding: 4, borderRadius: 8, borderWidth: 2, borderColor: 'transparent', backgroundColor: 'rgba(47,125,109,0.08)' },
  meldTarget: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  piles: { flexDirection: 'row', gap: 14, alignSelf: 'stretch', alignItems: 'flex-start' },
  pileLabel: { fontSize: 12, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
  handHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'stretch', marginTop: 4 },
  sortLink: { color: colors.accent, fontSize: 13, fontWeight: '600', paddingVertical: 4 },
  opponentNote: { fontSize: 12, color: colors.textMuted },
  summaryBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  summaryCard: { backgroundColor: colors.background, borderRadius: 18, width: '100%', maxWidth: 520, maxHeight: '94%', overflow: 'hidden' },
  summaryTitle: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  summarySub: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  scoreTable: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  scoreRow: { flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: colors.border },
  scoreHead: { flex: 1, fontSize: 11, fontWeight: '700', color: colors.textMuted, textAlign: 'right', textTransform: 'uppercase' },
  scoreCell: { flex: 1, fontSize: 15, color: colors.text, textAlign: 'right' },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  handoffSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  tally: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', gap: 8, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingVertical: 8, marginTop: 4 },
  tallyCell: { alignItems: 'center', minWidth: 70 },
  tallyLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  tallyValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  tallyOp: { fontSize: 20, fontWeight: '800', color: colors.textMuted },
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  popup: { backgroundColor: colors.accent, borderRadius: 20, paddingVertical: 20, paddingHorizontal: 24, alignItems: 'center', gap: 6, maxWidth: 340, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, elevation: 10 },
  popupText: { color: '#fff', fontSize: 15, textAlign: 'center', lineHeight: 21 },
  popupTitle: { color: '#fff', fontSize: 24, fontWeight: '800' },
})
