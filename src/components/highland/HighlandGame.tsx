import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import {
  ROUTES,
  canPlayOnRoute,
  isBacker,
  routeOf,
  routeScore,
  valueOf,
  type HighlandMove,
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

/** A Highland Exploration card: route color, value (or a Backer handshake), route emoji. */
function HCard({
  card,
  w,
  selected,
  dim,
  onPress,
}: {
  card: string
  w: number
  selected?: boolean
  dim?: boolean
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
        dim && { opacity: 0.45 },
      ]}
    >
      <Text style={[styles.cardValue, { fontSize: w * (backer ? 0.42 : 0.5) }]}>{backer ? '🤝' : valueOf(card)}</Text>
      <Text style={[styles.cardEmoji, { fontSize: w * 0.26 }]}>{route.emoji}</Text>
    </Pressable>
  )
}

/** A small chip for a card sitting on a route. */
function Chip({ card }: { card: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: ROUTES[routeOf(card)].color }]}>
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
  const lastResult = state.results.at(-1)
  const resultKey = `${game.id}:${lastResult?.round}`
  const [showResult, setShowResult] = useState(!!lastResult && !dismissed.has(resultKey))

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

  if (!revealed) {
    return (
      <View style={styles.handoff}>
        <Text style={styles.handoffTitle}>{names[state.turn]}'s turn</Text>
        <Text style={styles.handoffSub}>Pass the phone to {names[state.turn]}. Cards stay hidden until they tap below.</Text>
        <View style={{ flexDirection: 'row', width: 220 }}>
          <GameButton label="Show my cards" primary onPress={reveal} />
        </View>
      </View>
    )
  }

  const selRoute = selected ? routeOf(selected) : null
  const canPlay = myTurn && state.phase === 'play' && !!selected && canPlayOnRoute(state.routes[actor][selRoute!], selected)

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
  else if (!selected) message = 'Tap a card in your hand to play it.'
  else message = canPlay ? `Add it to your ${ROUTES[selRoute!].name} route, or discard it.` : `Too low for your ${ROUTES[selRoute!].name} route — discard it instead?`

  const routesRow = (p: PlayerIndex, mine: boolean) => (
    <View style={styles.routes}>
      {ROUTES.map((r, i) => {
        const cards = state.routes[p][i]
        const score = routeScore(cards)
        return (
          <Pressable
            key={i}
            disabled={!mine || !canPlay || selRoute !== i || busy}
            onPress={() => selected && send({ type: 'play', card: selected, to: 'route' })}
            style={[
              styles.route,
              { width: colW, borderColor: mine && canPlay && selRoute === i ? r.color : 'transparent' },
            ]}
            accessibilityLabel={`${mine ? 'my' : 'their'} route ${r.name}`}
          >
            <Text style={styles.routeHead}>{r.emoji}</Text>
            <View style={styles.chips}>
              {cards.map((c) => (
                <Chip key={c} card={c} />
              ))}
            </View>
            {cards.length > 0 && <Text style={[styles.routeScore, score < 0 && { color: colors.danger }]}>{score > 0 ? '+' : ''}{score}</Text>}
          </Pressable>
        )
      })}
    </View>
  )

  return (
    <ScrollView contentContainerStyle={[gameStyles.container, { paddingBottom: 24 }]}>
      <PlayerBar
        names={names}
        me={me}
        turn={state.turn}
        active={state.status === 'active'}
        markers={[<Text key={0}>🧭</Text>, <Text key={1}>🧭</Text>]}
        values={state.totals.map((t) => `${t} pts`)}
        subs={[0, 1].map(() => `Round ${state.round} of ${state.rounds}`)}
      />

      {showResult && lastResult && (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>Round {lastResult.round} results</Text>
          {[0, 1].map((p) => (
            <Text key={p} style={styles.resultLine}>
              {names[p]}: <Text style={{ fontWeight: '800' }}>{lastResult.score[p] > 0 ? '+' : ''}{lastResult.score[p]}</Text>
              {'  '}
              <Text style={{ color: colors.textMuted }}>
                ({ROUTES.map((r, i) => (lastResult.routes[p][i] ? `${r.emoji}${lastResult.routes[p][i]}` : null)).filter(Boolean).join(' ') || 'no routes'})
              </Text>
            </Text>
          ))}
          <Pressable
            onPress={() => {
              dismissed.add(resultKey)
              setShowResult(false)
            }}
          >
            <Text style={styles.resultOk}>OK</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.label}>{names[opponent]}'s routes · {routeTotal(state, opponent)} pts this round</Text>
      {routesRow(opponent, false)}

      {/* Discard piles and deck */}
      <View style={styles.middle}>
        {ROUTES.map((r, i) => {
          const pile = state.discards[i]
          const top = pile.at(-1)
          const canTake = myTurn && state.phase === 'draw' && !!top && state.justDiscarded !== i && !busy
          const canDrop = myTurn && state.phase === 'play' && selRoute === i && !busy
          return (
            <Pressable
              key={i}
              onPress={() => (canTake ? send({ type: 'draw', from: 'discard', route: i }) : canDrop ? send({ type: 'play', card: selected!, to: 'discard' }) : undefined)}
              style={[styles.pile, { width: colW, borderColor: canDrop || canTake ? r.color : colors.border }]}
              accessibilityLabel={`discard ${r.name}`}
            >
              {top ? <HCard card={top} w={colW - 14} dim={state.justDiscarded === i && myTurn} /> : <Text style={{ fontSize: 20, opacity: 0.4 }}>{r.emoji}</Text>}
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
        <Text style={styles.deckText}>🂠 Deck · {state.deck.length} left</Text>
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
        state.phase === 'play' && (
          <View style={gameStyles.actions}>
            <GameButton label="Discard" disabled={!selected || busy} onPress={() => selected && send({ type: 'play', card: selected, to: 'discard' })} />
            <GameButton label="Play on route" primary disabled={!canPlay || busy} onPress={() => selected && send({ type: 'play', card: selected, to: 'route' })} />
          </View>
        )
      )}

      <View style={styles.hand}>
        {hand.map((c) => (
          <HCard
            key={c}
            card={c}
            w={handW}
            selected={selected === c}
            onPress={myTurn && state.phase === 'play' ? () => { setSelected(selected === c ? null : c); setError(null) } : undefined}
          />
        ))}
      </View>

      {state.status === 'active' && (
        <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
          <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
        </View>
      )}
    </ScrollView>
  )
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
  routeScore: { fontSize: 12, fontWeight: '800', color: colors.accent },
  middle: { flexDirection: 'row', gap: 4, alignSelf: 'stretch', justifyContent: 'space-between' },
  pile: { height: 80, borderRadius: 8, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  pileCount: { position: 'absolute', right: 3, bottom: 1, fontSize: 10, color: colors.textMuted, fontWeight: '700' },
  deck: { alignSelf: 'stretch', borderRadius: 10, paddingVertical: 10, backgroundColor: '#2F5D8C', alignItems: 'center', opacity: 0.8 },
  deckActive: { opacity: 1, borderWidth: 3, borderColor: '#F2B705' },
  deckText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  hand: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center', paddingTop: 10 },
  card: { borderRadius: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' },
  cardSelected: { transform: [{ translateY: -10 }], borderColor: '#F2B705', borderWidth: 3 },
  cardValue: { color: '#fff', fontWeight: '900' },
  cardEmoji: { position: 'absolute', bottom: 2 },
  resultBox: { alignSelf: 'stretch', backgroundColor: colors.accentSoft, borderRadius: 12, padding: 12, gap: 4 },
  resultTitle: { fontWeight: '800', color: colors.text, fontSize: 15 },
  resultLine: { color: colors.text, fontSize: 14 },
  resultOk: { color: colors.accent, fontWeight: '700', alignSelf: 'flex-end', padding: 4 },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  handoffSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
})
