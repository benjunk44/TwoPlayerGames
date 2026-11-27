import { useEffect, useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import {
  ROUTES,
  canPlayOnRoute,
  rulesOf,
  isBacker,
  routeOf,
  BIG_ROUTE,
  BIG_ROUTE_BONUS,
  START_COST,
  routeScore,
  valueOf,
  type HighlandMove,
  type HighlandRecord,
  type HighlandState,
  type PlayerIndex,
} from '../../games/highland/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'
import { useTurnReveal } from '../cards/useTurnReveal'

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: HighlandMove) => Promise<void>
  onRematch: () => void
}

const dismissed = new Set<string>()
// Last turn number each game was shown at on this device, to know when to pop up a turn notice.
const seenTurn = new Map<string, number>()
const GLOW = '#F2B705'

/** A Highland Exploration card: route color, value (or a Backer handshake), route emoji. */
function HCard({
  card,
  w,
  selected,
  dim,
  glow,
  onPress,
}: {
  card: string
  w: number
  selected?: boolean
  dim?: boolean
  glow?: boolean
  onPress?: () => void
}) {
  const route = ROUTES[routeOf(card)]
  const backer = isBacker(card)
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={`card ${card}`}
      style={[
        styles.card,
        { width: w, height: w * 1.4, backgroundColor: route.color },
        selected && styles.cardSelected,
        glow && styles.glow,
        dim && { opacity: 0.45 },
      ]}
    >
      <Text style={[styles.cardValue, { fontSize: w * (backer ? 0.42 : 0.5) }]}>{backer ? '🤝' : valueOf(card)}</Text>
      <Text style={[styles.cardEmoji, { fontSize: w * 0.26 }]}>{route.emoji}</Text>
    </Pressable>
  )
}

/** A small chip for a card sitting on a route. */
function Chip({ card, glow }: { card: string; glow?: boolean }) {
  return (
    <View style={[styles.chip, { backgroundColor: ROUTES[routeOf(card)].color }, glow && styles.glow]}>
      <Text style={styles.chipText}>{isBacker(card) ? '🤝' : valueOf(card)}</Text>
    </View>
  )
}

export default function HighlandGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as HighlandState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const opponent: PlayerIndex = actor === 0 ? 1 : 0
  const isLocal = me === null
  const myTurn = state.status === 'active' && state.turn === actor

  const [revealed, reveal] = useTurnReveal(game.id, state.turnNumber, isLocal && state.status === 'active')
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)
  const [mulligan, setMulligan] = useState(false) // Callie's Custom: next route play ignores the order rules
  const lastResult = state.results.at(-1)
  const resultKey = `${game.id}:${lastResult?.round}`
  const finalKey = `${game.id}:final`
  const [showResult, setShowResult] = useState(
    state.status === 'finished' ? state.endReason === 'rounds' && !dismissed.has(finalKey) : !!lastResult && !dismissed.has(resultKey),
  )

  // This round's history, and the last card each player played this round.
  const roundHistory = useMemo(() => {
    const start = state.history.map((h) => h.type).lastIndexOf('round')
    return state.history.slice(start + 1)
  }, [state.history])
  const lastPlayed = ([0, 1] as PlayerIndex[]).map((p) => [...roundHistory].reverse().find((h) => h.player === p && h.type === 'play')?.card)

  // "Your turn" / "Turn over" pop-up when the turn has changed since this game was last on screen.
  const [toast, setToast] = useState<{ title: string; sub?: string } | null>(() => {
    const prev = seenTurn.get(game.id)
    if (isLocal || prev === undefined || prev === state.turnNumber || state.status !== 'active' || showResult) return null
    return myTurn
      ? { title: 'Your turn!', sub: describeTurn(roundHistory, opponent, names[opponent]) }
      : { title: 'Turn over', sub: `${names[state.turn]}'s turn now` }
  })
  useEffect(() => {
    seenTurn.set(game.id, state.turnNumber)
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const { width } = useWindowDimensions()
  const inner = Math.min(width, 520) - 24
  const colW = Math.floor(inner / 5) - 4
  const handW = Math.min(52, Math.floor(inner / 8) - 4)

  const hand = useMemo(
    () => [...state.hands[actor]].sort((a, b) => routeOf(a) - routeOf(b) || valueOf(a) - valueOf(b)),
    [state.hands, actor],
  )

  async function send(move: HighlandMove) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const summary = showResult && (state.status === 'finished' ? state.results.length > 0 : !!lastResult)
  function closeSummary() {
    dismissed.add(state.status === 'finished' ? finalKey : resultKey)
    setShowResult(false)
  }
  // Round results aren't secret, so they show even over the pass-the-phone screen.
  const summaryModal = (
    <Modal visible={!!summary} transparent animationType="fade" onRequestClose={closeSummary}>
    <View style={styles.modalBackdrop}>
      <View style={styles.modal}>
        <RoundSummary state={state} names={names} />
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          {state.status === 'finished' && <GameButton label="Rematch" onPress={() => { closeSummary(); onRematch() }} />}
          <GameButton label={state.status === 'finished' ? 'Close' : `Start round ${state.round}`} primary onPress={closeSummary} />
        </View>
      </View>
    </View>
  </Modal>
  )

  if (!revealed) {
    return (
      <View style={styles.handoff}>
        <Text style={styles.handoffTitle}>{names[state.turn]}'s turn</Text>
        <Text style={styles.handoffSub}>Pass the phone to {names[state.turn]}. Cards stay hidden until they tap below.</Text>
        <View style={{ flexDirection: 'row', width: 220 }}>
          <GameButton label="Show my cards" primary onPress={reveal} />
        </View>
        {summaryModal}
      </View>
    )
  }

  const selRoute = selected ? routeOf(selected) : null
  const callie = rulesOf(state) === 'callie'
  const playing = state.phase === 'play' || state.phase === 'final'
  const mulliganUsed = !!state.mulligansUsed?.[actor]
  const canPlay = myTurn && playing && !!selected && (mulligan || canPlayOnRoute(state.routes[actor][selRoute!], selected))
  const finalLeft = state.finalPlays?.[actor] ?? 0
  const playToRoute = () => selected && send({ type: 'play', card: selected, to: 'route', ...(mulligan ? { mulligan: true } : {}) })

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
  else if (state.phase === 'draw') message = 'Now draw: tap the deck, or the top card of a discard pile.'
  else if (state.phase === 'final' && !selected)
    message = `Deck's empty! Final plays: ${finalLeft} left for you — play or discard, no drawing.`
  else if (mulligan && selected) message = `Mulligan: this card can go on your ${ROUTES[selRoute!].name} route in any order.`
  else if (!selected) message = 'Tap a card in your hand to play it.'
  else message = canPlay ? `Add it to your ${ROUTES[selRoute!].name} route, or discard it.` : `Too low for your ${ROUTES[selRoute!].name} route — discard it instead?`

  const routesRow = (p: PlayerIndex, mine: boolean) => (
    <View style={styles.routes}>
      {ROUTES.map((r, i) => {
        const cards = state.routes[p][i]
        const backers = cards.filter(isBacker).length
        const base = cards.reduce((sum, c) => sum + valueOf(c), 0) - START_COST
        return (
          <Pressable
            key={i}
            disabled={!mine || !canPlay || selRoute !== i || busy}
            onPress={playToRoute}
            style={[
              styles.route,
              { width: colW, borderColor: mine && canPlay && selRoute === i ? r.color : 'transparent' },
            ]}
            accessibilityLabel={`${mine ? 'my' : 'their'} route ${r.name}`}
          >
            <Text style={styles.routeHead}>{r.emoji}</Text>
            <View style={styles.chips}>
              {cards.map((c) => (
                <Chip key={c} card={c} glow={c === lastPlayed[p]} />
              ))}
            </View>
            {cards.length > 0 && (
              <Text style={styles.routeScore} accessibilityLabel={`route score ${routeScore(cards)}`}>
                <Text style={{ color: base < 0 ? colors.danger : '#2E8B57' }}>{base > 0 ? '+' : ''}{base}</Text>
                {backers > 0 && <Text style={{ color: r.color }}> ×{backers + 1}</Text>}
              </Text>
            )}
            {cards.length >= BIG_ROUTE ? (
              <Text style={styles.bonus}>+{BIG_ROUTE_BONUS} bonus</Text>
            ) : cards.length >= BIG_ROUTE - 2 ? (
              <Text style={styles.bonusHint}>{cards.length}/{BIG_ROUTE} for +{BIG_ROUTE_BONUS}</Text>
            ) : null}
          </Pressable>
        )
      })}
    </View>
  )

  return (
    <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={[gameStyles.container, { paddingBottom: 24 }]}>
      <PlayerBar
        names={names}
        me={me}
        turn={state.turn}
        active={state.status === 'active'}
        markers={[<Text key={0}>🧭</Text>, <Text key={1}>🧭</Text>]}
        values={state.totals.map((t) => `${t} pts`)}
        subs={[0, 1].map(() => `${callie ? "Callie's Custom · " : ''}Round ${state.round} of ${state.rounds}`)}
      />

      <Text style={styles.label}>{names[opponent]}'s routes · {routeTotal(state, opponent)} pts this round</Text>
      {routesRow(opponent, false)}

      {/* Discard piles and deck */}
      <View style={styles.middle}>
        {ROUTES.map((r, i) => {
          const pile = state.discards[i]
          const top = pile.at(-1)
          const canTake = myTurn && state.phase === 'draw' && !!top && state.justDiscarded !== i && !busy
          const canDrop = myTurn && playing && selRoute === i && !busy
          return (
            <Pressable
              key={i}
              onPress={() => (canTake ? send({ type: 'draw', from: 'discard', route: i }) : canDrop ? send({ type: 'play', card: selected!, to: 'discard' }) : undefined)}
              style={[styles.pile, { width: colW, borderColor: canDrop || canTake ? r.color : colors.border }]}
              accessibilityLabel={`discard ${r.name}`}
            >
              {top ? <HCard card={top} w={colW - 14} dim={state.justDiscarded === i && myTurn} glow={top === lastPlayed[0] || top === lastPlayed[1]} /> : <Text style={{ fontSize: 20, opacity: 0.4 }}>{r.emoji}</Text>}
              {pile.length > 1 && <Text style={styles.pileCount}>{pile.length}</Text>}
            </Pressable>
          )
        })}
      </View>
      <Pressable
        disabled={!myTurn || state.phase !== 'draw' || busy}
        onPress={() => send({ type: 'draw', from: 'deck' })}
        style={[styles.deck, myTurn && state.phase === 'draw' && styles.deckActive]}
        accessibilityLabel="deck"
      >
        <Text style={styles.deckText}>
          {state.phase === 'final'
            ? `Deck empty · final plays: ${names[0]} ${state.finalPlays?.[0] ?? 0}, ${names[1]} ${state.finalPlays?.[1] ?? 0}`
            : `🂠 Deck · ${state.deck.length} left`}
        </Text>
      </Pressable>

      <Text style={styles.label}>Your routes · {routeTotal(state, actor)} pts this round</Text>
      {routesRow(actor, true)}

      <Text style={[gameStyles.message, error && gameStyles.error, state.status === 'finished' && gameStyles.finished]}>{message}</Text>

      {state.status === 'finished' ? (
        <View style={gameStyles.actions}>
          <GameButton label="Rematch" primary onPress={onRematch} />
        </View>
      ) : (
        myTurn &&
        playing && (
          <View style={gameStyles.actions}>
            <GameButton label="Discard" disabled={!selected || busy} onPress={() => selected && send({ type: 'play', card: selected, to: 'discard' })} />
            <GameButton label={mulligan ? 'Play (mulligan)' : 'Play on route'} primary disabled={!canPlay || busy} onPress={playToRoute} />
          </View>
        )
      )}

      {callie && state.status === 'active' && (
        <View style={[styles.mulliganBox, mulligan && styles.mulliganOn, mulliganUsed && { opacity: 0.55 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.mulliganTitle}>🎲 Mulligan {mulliganUsed ? '— used this round' : '— 1 per round'}</Text>
            <Text style={styles.mulliganText}>Put any card on its route, ignoring the order rules (e.g. a 🤝 or a 2 after a 5).</Text>
          </View>
          {!mulliganUsed && (
            <Pressable
              disabled={!myTurn || !playing}
              onPress={() => { setMulligan(!mulligan); setError(null) }}
              style={[styles.mulliganButton, mulligan && styles.mulliganButtonOn, (!myTurn || !playing) && { opacity: 0.4 }]}
              accessibilityLabel="mulligan"
            >
              <Text style={[styles.mulliganButtonText, mulligan && { color: '#fff' }]}>{mulligan ? 'Active ✓' : 'Use'}</Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.hand}>
        {hand.map((c) => (
          <HCard
            key={c}
            card={c}
            w={handW}
            selected={selected === c}
            onPress={myTurn && playing ? () => { setSelected(selected === c ? null : c); setError(null) } : undefined}
          />
        ))}
      </View>

      {state.status === 'active' && (
        <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
          <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
        </View>
      )}
    </ScrollView>

    {toast && (
      <Pressable style={styles.toastWrap} onPress={() => setToast(null)}>
        <View style={[styles.toast, toast.title === 'Your turn!' && styles.toastMine]}>
          <Text style={styles.toastTitle}>{toast.title}</Text>
          {toast.sub ? <Text style={styles.toastSub}>{toast.sub}</Text> : null}
        </View>
      </Pressable>
    )}

    {summaryModal}
    </View>
  )
}

/** Pop-up contents: per-route scores for the latest round, plus running totals (and the winner at the end). */
function RoundSummary({ state, names }: { state: HighlandState; names: string[] }) {
  const finished = state.status === 'finished'
  const result = state.results.at(-1)!
  const title = finished
    ? state.winner === null
      ? `Game over — it's a tie!`
      : `Game over — ${names[state.winner]} wins!`
    : `Round ${result.round} of ${state.rounds} complete`
  return (
    <View style={{ gap: 10, alignSelf: 'stretch' }}>
      <Text style={styles.modalTitle}>{title}</Text>
      <View style={styles.table}>
        <View style={styles.tr}>
          <Text style={[styles.th, { flex: 1.4 }]}>Round {result.round}</Text>
          <Text style={styles.th}>{names[0]}</Text>
          <Text style={styles.th}>{names[1]}</Text>
        </View>
        {ROUTES.map((r, i) => (
          <View key={i} style={styles.tr}>
            <Text style={[styles.td, { flex: 1.4, textAlign: 'left' }]}>
              {r.emoji} {r.name}
            </Text>
            {[0, 1].map((p) => (
              <Text key={p} style={[styles.td, result.routes[p][i] < 0 && { color: colors.danger }]}>
                {result.routes[p][i] === 0 && state.results.length ? '—' : result.routes[p][i]}
              </Text>
            ))}
          </View>
        ))}
        <View style={[styles.tr, styles.trTotal]}>
          <Text style={[styles.td, styles.bold, { flex: 1.4, textAlign: 'left' }]}>Round score</Text>
          {[0, 1].map((p) => (
            <Text key={p} style={[styles.td, styles.bold]}>
              {result.score[p] > 0 ? '+' : ''}
              {result.score[p]}
            </Text>
          ))}
        </View>
        {state.rounds > 1 && (
          <View style={[styles.tr, styles.trTotal]}>
            <Text style={[styles.td, styles.bold, { flex: 1.4, textAlign: 'left' }]}>
              {finished ? 'Final total' : `Total after ${result.round}`}
            </Text>
            {[0, 1].map((p) => (
              <Text key={p} style={[styles.td, styles.bold]}>
                {state.totals[p]}
              </Text>
            ))}
          </View>
        )}
      </View>
      {finished && state.rounds > 1 && (
        <Text style={styles.modalNote}>
          Rounds: {state.results.map((r) => `${r.score[0]} / ${r.score[1]}`).join(' · ')}
        </Text>
      )}
    </View>
  )
}

function describeTurn(history: HighlandRecord[], player: PlayerIndex, name: string): string | undefined {
  const mine = history.filter((h) => h.player === player)
  const play = [...mine].reverse().find((h) => h.type === 'play')
  const draw = [...mine].reverse().find((h) => h.type === 'draw')
  if (!play?.card) return undefined
  const r = ROUTES[routeOf(play.card)]
  const what = isBacker(play.card) ? 'a Backer' : `a ${valueOf(play.card)}`
  const did = play.to === 'route' ? `${name} played ${what} on ${r.emoji} ${r.name}` : `${name} discarded ${what} ${r.emoji}`
  const from = draw?.from === 'deck' || draw?.from === undefined ? 'drew from the deck' : `took the ${ROUTES[draw.from as number].name} discard`
  return `${did} and ${from}.`
}

function routeTotal(state: HighlandState, p: PlayerIndex): number {
  return state.routes[p].reduce((s, r) => s + routeScore(r), 0)
}

const styles = StyleSheet.create({
  label: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', color: colors.textMuted },
  routes: { flexDirection: 'row', gap: 4, alignSelf: 'stretch', justifyContent: 'space-between' },
  route: { minHeight: 70, borderRadius: 8, borderWidth: 2, backgroundColor: colors.surface, alignItems: 'center', paddingVertical: 4, gap: 3 },
  routeHead: { fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 2 },
  chip: { minWidth: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  chipText: { color: '#fff', fontWeight: '800', fontSize: 11 },
  routeScore: { fontSize: 12, fontWeight: '800' },
  bonus: { fontSize: 10, fontWeight: '800', color: '#2E8B57' },
  mulliganBox: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, padding: 10 },
  mulliganOn: { borderColor: '#7B4FA0', backgroundColor: '#F3ECFA' },
  mulliganTitle: { fontWeight: '800', color: colors.text, fontSize: 14 },
  mulliganText: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  mulliganButton: { borderRadius: 999, borderWidth: 2, borderColor: '#7B4FA0', paddingVertical: 8, paddingHorizontal: 14 },
  mulliganButtonOn: { backgroundColor: '#7B4FA0' },
  mulliganButtonText: { color: '#7B4FA0', fontWeight: '800' },
  bonusHint: { fontSize: 9, color: colors.textMuted },
  glow: { borderWidth: 2.5, borderColor: GLOW, shadowColor: GLOW, shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  toastWrap: { position: 'absolute', top: 70, left: 0, right: 0, alignItems: 'center' },
  toast: { backgroundColor: '#2B2620', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 20, maxWidth: 340, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, elevation: 8 },
  toastMine: { backgroundColor: colors.accent },
  toastTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  toastSub: { color: '#fff', fontSize: 13, marginTop: 3, textAlign: 'center', opacity: 0.9 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 14, width: '100%', maxWidth: 400 },
  modalTitle: { fontSize: 19, fontWeight: '800', color: colors.text, textAlign: 'center' },
  modalNote: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  table: { borderRadius: 10, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  tr: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: colors.border },
  trTotal: { backgroundColor: colors.accentSoft },
  th: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.textMuted, textAlign: 'right' },
  td: { flex: 1, fontSize: 14, color: colors.text, textAlign: 'right' },
  bold: { fontWeight: '800' },
  middle: { flexDirection: 'row', gap: 4, alignSelf: 'stretch', justifyContent: 'space-between' },
  pile: { height: 80, borderRadius: 8, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  pileCount: { position: 'absolute', right: 3, bottom: 1, fontSize: 10, color: colors.textMuted, fontWeight: '700' },
  deck: { alignSelf: 'stretch', borderRadius: 10, paddingVertical: 10, backgroundColor: '#2F5D8C', alignItems: 'center', opacity: 0.8 },
  deckActive: { opacity: 1, borderWidth: 3, borderColor: '#F2B705' },
  deckText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  hand: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, rowGap: 16, justifyContent: 'center', paddingTop: 12 },
  card: { borderRadius: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' },
  cardSelected: { transform: [{ translateY: -10 }], borderColor: '#F2B705', borderWidth: 3 },
  cardValue: { color: '#fff', fontWeight: '900' },
  cardEmoji: { position: 'absolute', bottom: 2 },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  handoffSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
})
