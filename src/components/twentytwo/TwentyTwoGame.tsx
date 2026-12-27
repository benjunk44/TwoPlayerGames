import { useEffect, useMemo, useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  KNOCKOUT,
  cardPoints,
  checkPlay,
  rankOf,
  sortHand,
  type Play,
  type PlayerIndex,
  type TwentyTwoMove,
  type TwentyTwoRecord,
  type TwentyTwoState,
} from '../../games/twentytwo/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'
import { playSound, preloadSounds } from '../../lib/sounds'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'
import { CARD_W, CardBack, Hand, PlayingCard } from '../cards/PlayingCard'
import { useTurnReveal } from '../cards/useTurnReveal'
import { useNewMoves } from '../useNewMoves'

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: TwentyTwoMove) => Promise<void>
  onRematch: () => void
}

const SUIT: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' }
export const cardName = (c: string) => `${c[0] === 'T' ? '10' : c[0]}${SUIT[c[1]]}`
const list = (cards: string[]) => cards.map(cardName).join(' ')

const dismissed = new Set<string>()
// Exchanges made on this device, waiting to be shown ("you traded … and got …") after the screen reloads.
const pendingExchange = new Set<string>()
const seenTurn = new Map<string, number>()

/** "Callie led 9♠ 9♥." / "Callie swapped 3 cards." for the turn pop-up and handoff screen. */
function describe(h: TwentyTwoRecord | undefined, names: string[]): string | undefined {
  if (!h) return undefined
  const who = names[h.player]
  if (h.type === 'exchange') return h.count ? `${who} swapped ${h.count} card${h.count > 1 ? 's' : ''}.` : `${who} kept their hand.`
  if (h.type === 'play') return `${who} played ${list(h.cards!)}.`
  return undefined
}

function TrickRow({ plays, names, winner }: { plays: Play[]; names: string[]; winner?: PlayerIndex }) {
  return (
    <View style={styles.trickRow}>
      {plays.map((p, i) => (
        <View key={i} style={styles.trickPlay}>
          <Text style={[styles.trickName, winner === p.player && { color: '#F2C94C' }]}>
            {names[p.player]}
            {i === 0 ? ' led' : p.beat ? (rankOf(p.cards[0]) === rankOf(plays[0].cards[0]) && p.cards.every((c) => c[0] === p.cards[0][0]) ? ' tied' : ' beat it') : ' played low'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {p.cards.map((c) => (
              <PlayingCard key={c} card={c} highlight={winner === p.player} />
            ))}
          </View>
        </View>
      ))}
    </View>
  )
}

export default function TwentyTwoGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as TwentyTwoState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const isLocal = me === null
  const actor: PlayerIndex = me ?? state.turn
  const opponent: PlayerIndex = actor === 0 ? 1 : 0
  const active = state.status === 'active'
  const myTurn = active && state.turn === actor

  const [revealed, reveal] = useTurnReveal(game.id, state.turnNumber, isLocal && active)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)

  const lastResult = state.results.at(-1)
  const resultKey = `${game.id}:${lastResult?.hand}`
  const handJustEnded = !!lastResult && (state.status === 'finished' ? state.endReason === 'knockout' : state.hand === lastResult.hand + 1 && state.phase === 'exchange')
  const [showResult, setShowResult] = useState(handJustEnded && !dismissed.has(resultKey))
  const closeSummary = () => {
    dismissed.add(resultKey)
    setShowResult(false)
  }

  const lastEvent = [...state.history].reverse().find((h) => h.type === 'play' || h.type === 'exchange')
  const [toast, setToast] = useState<string | null>(() => {
    const prev = seenTurn.get(game.id)
    if (isLocal || prev === undefined || prev === state.turnNumber || !myTurn || showResult) return null
    return describe(lastEvent?.player === opponent ? lastEvent : undefined, names) ?? 'Your turn!'
  })
  useEffect(() => {
    seenTurn.set(game.id, state.turnNumber)
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const prevCount = useNewMoves(game.id, state.history.length)
  useEffect(() => {
    preloadSounds(['card', 'chime', 'fanfare'])
    if (prevCount === null) return
    const fresh = state.history.slice(prevCount)
    if (state.status === 'finished') playSound('fanfare')
    else if (fresh.some((h) => h.type === 'hand')) playSound('chime')
    else playSound('card')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Pop-up listing what this device's player just traded in and got back.
  const [exchangeNote, setExchangeNote] = useState(() => {
    const rec = [...state.history].reverse().find((h) => h.type === 'exchange' && pendingExchange.has(`${game.id}:${state.hand}:${h.player}`))
    if (!rec) return null
    pendingExchange.delete(`${game.id}:${state.hand}:${rec.player}`)
    return rec
  })

  async function send(move: TwentyTwoMove) {
    if (move.type === 'exchange' && move.cards.length) pendingExchange.add(`${game.id}:${state.hand}:${actor}`)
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

  const hand = useMemo(() => sortHand(state.hands[actor]), [state.hands, actor])
  const exchanging = state.phase === 'exchange'
  const leading = !exchanging && state.trick.length === 0
  const lead = state.trick[0]
  const need = lead?.cards.length ?? 0
  const check = !exchanging && myTurn && selected.length > 0 ? checkPlay(state, actor, selected) : null
  const lowest = need ? hand.slice(0, need) : []
  const canBeat = useMemo(() => {
    if (!lead || !myTurn) return false
    return hand.filter((c) => rankOf(c) >= rankOf(lead.cards[0])).length >= need
  }, [lead, myTurn, hand, need])
  const lastTrickOfHand = !exchanging && hand.length === 1 && state.hands[opponent].length <= 1

  function toggle(c: string) {
    if (!myTurn || busy) return
    setError(null)
    if (exchanging) return setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))
    if (lead) {
      // Following: pick up to the needed number of cards.
      if (need === 1) return setSelected([c])
      return setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length >= need ? s : [...s, c]))
    }
    // Leading: one card, or more of the same rank.
    setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : s.length && s[0][0] === c[0] ? [...s, c] : [c]))
  }

  let message: string
  if (state.status === 'finished') {
    message =
      state.endReason === 'resigned'
        ? `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
        : state.winner === null
          ? `You both hit ${state.points[0]} — it's a tie!`
          : `${names[state.winner === 0 ? 1 : 0]} reached ${state.points[state.winner === 0 ? 1 : 0]} and is out — ${names[state.winner!]} wins!`
  } else if (error) message = error
  else if (!myTurn) message = `Waiting for ${names[state.turn]}…`
  else if (exchanging)
    message = selected.length
      ? `Swap ${selected.length} card${selected.length > 1 ? 's' : ''} for new ones from the stock?`
      : 'Exchange: tap any cards you want to swap, or keep your hand.'
  else if (lastTrickOfHand && lead && selected.length === 1)
    message =
      rankOf(selected[0]) === rankOf(lead.cards[0])
        ? `That ties — you'd both take ${cardPoints(selected[0])} penalty points.`
        : rankOf(selected[0]) > rankOf(lead.cards[0])
          ? `That wins the last trick — ${cardPoints(selected[0])} penalty points for you.`
          : `That loses the last trick — ${names[opponent]} takes the penalty.`
  else if (lastTrickOfHand)
    message = lead ? 'Last trick — whoever wins it takes the penalty (a tie: you both do)!' : 'Last trick! Lead your final card — try not to win it.'
  else if (leading) message = 'Your lead: tap a card, or several of the same rank. Keep at least one back.'
  else if (check?.error) message = check.error
  else if (selected.length === need) message = check?.beat ? 'That wins the trick.' : 'That loses the trick.'
  else message = canBeat ? `Play ${need} card${need > 1 ? 's' : ''}: all matching or beating the lead (any mix), or your lowest.` : `You can't beat it — play your lowest ${need > 1 ? need + ' cards' : 'card'}.`

  const summaryModal = lastResult && (
    <Modal visible={showResult} transparent animationType="fade" onRequestClose={closeSummary}>
      <View style={styles.backdrop}>
        <View style={styles.modal}>
          <Text style={styles.modalTitle}>{state.status === 'finished' ? 'Game over' : `Hand ${lastResult.hand} over`}</Text>
          <TrickRow plays={lastResult.lastTrick} names={names} winner={lastResult.tie ? undefined : lastResult.loser} />
          <Text style={styles.modalText}>
            {lastResult.tie ? (
              <>
                A tie on the last trick — you <Text style={{ fontWeight: '800' }}>both</Text> take{' '}
                <Text style={{ fontWeight: '800' }}>{lastResult.points} penalty points</Text>.
              </>
            ) : (
              <>
                {names[lastResult.loser]} won the last trick with {cardName(lastResult.card)} and takes{' '}
                <Text style={{ fontWeight: '800' }}>{lastResult.points} penalty points</Text>.
              </>
            )}
            {state.status === 'active' ? ` Next hand: ${lastResult.points} cards each.` : ''}
          </Text>
          <View style={styles.totals}>
            {([0, 1] as PlayerIndex[]).map((p) => (
              <Text key={p} style={styles.totalsRow}>
                {names[p]}: {state.points[p]} / {KNOCKOUT}
                {state.penalties[p].length ? `  (${list(state.penalties[p])})` : ''}
              </Text>
            ))}
            {state.status === 'finished' && <Text style={[styles.totalsRow, { fontWeight: '800', marginTop: 4 }]}>{message}</Text>}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
            {state.status === 'finished' && <GameButton label="Rematch" onPress={() => { closeSummary(); onRematch() }} />}
            <GameButton label={state.status === 'finished' ? 'Close' : `Deal hand ${state.hand} (${lastResult.points} cards)`} primary onPress={closeSummary} />
          </View>
        </View>
      </View>
    </Modal>
  )

  const exchangeModal = exchangeNote && (
    <Modal visible transparent animationType="fade" onRequestClose={() => setExchangeNote(null)}>
      <View style={styles.backdrop}>
        <View style={styles.modal}>
          <Text style={styles.modalTitle}>
            {isLocal ? `${names[exchangeNote.player]} swapped` : 'You swapped'} {exchangeNote.count} card{exchangeNote.count === 1 ? '' : 's'}
          </Text>
          <Text style={styles.modalText}>Traded in</Text>
          <View style={styles.cardRow}>
            {exchangeNote.out?.map((c) => <PlayingCard key={c} card={c} />)}
          </View>
          <Text style={styles.modalText}>Got back</Text>
          <View style={styles.cardRow}>
            {exchangeNote.got?.map((c) => <PlayingCard key={c} card={c} highlight />)}
          </View>
          <View style={{ flexDirection: 'row', alignSelf: 'stretch' }}>
            <GameButton label="OK" primary onPress={() => setExchangeNote(null)} />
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
        {!showResult && describe(lastEvent, names) && <Text style={styles.handoffSub}>{describe(lastEvent, names)}</Text>}
        <View style={{ flexDirection: 'row', width: 220 }}>
          <GameButton label="Show my cards" primary onPress={reveal} />
        </View>
        {summaryModal}
        {exchangeModal}
      </View>
    )
  }

  const shownTrick = state.trick.length ? state.trick : state.lastTrick?.plays
  const shownWinner = state.trick.length ? undefined : state.lastTrick?.winner

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[gameStyles.container, { paddingBottom: 24 }]}>
        <PlayerBar
          names={names}
          me={me}
          turn={state.turn}
          active={active}
          markers={[<Text key={0}>🂠</Text>, <Text key={1}>🂠</Text>]}
          values={state.points.map((p) => `${p} / ${KNOCKOUT}`)}
          subs={([0, 1] as PlayerIndex[]).map((p) => (state.penalties[p].length ? `Penalties: ${list(state.penalties[p])}` : 'No penalties yet'))}
        />
        <Text style={gameStyles.status}>
          Hand {state.hand} · {names[state.dealer]} dealt · {exchanging ? `exchange · ${state.deck.length} in stock` : `${hand.length} card${hand.length === 1 ? '' : 's'} in ${isLocal ? names[actor] + "'s" : 'your'} hand`}
        </Text>

        <View style={styles.opponent}>
          {state.hands[opponent].map((_, i) => (
            <View key={i} style={{ marginLeft: i ? -22 : 0 }}>
              <CardBack scale={0.7} />
            </View>
          ))}
        </View>
        <Text style={styles.small}>{names[opponent]} holds {state.hands[opponent].length}</Text>

        <View style={styles.table}>
          {shownTrick?.length ? (
            <>
              {shownWinner !== undefined && <Text style={styles.small}>Previous trick — {names[shownWinner]} won it and leads</Text>}
              <TrickRow plays={shownTrick} names={names} winner={shownWinner} />
            </>
          ) : (
            <Text style={styles.small}>{exchanging ? 'Exchange before the first trick' : 'No cards played yet'}</Text>
          )}
        </View>

        <Text style={[gameStyles.message, (error || check?.error) && gameStyles.error, state.status === 'finished' && gameStyles.finished, lastTrickOfHand && myTurn && { color: colors.danger, fontWeight: '700' }]}>
          {message}
        </Text>

        <Hand
          cards={hand}
          cardWidth={CARD_W * 1.15}
          maxWidth={520}
          render={(c) => <PlayingCard card={c} scale={1.15} selected={selected.includes(c)} onPress={myTurn && !busy ? () => toggle(c) : undefined} />}
        />
        <Text style={styles.small}>
          {isLocal ? `${names[actor]}'s hand` : 'Your hand'} · penalty if stuck with it: {hand.map(cardPoints).join(', ') || '—'}
        </Text>

        <View style={gameStyles.actions}>
          {state.status === 'finished' ? (
            <GameButton label="Rematch" primary onPress={onRematch} />
          ) : myTurn && exchanging ? (
            <>
              <GameButton label="Keep hand" disabled={busy} onPress={() => send({ type: 'exchange', cards: [] })} />
              <GameButton label={selected.length ? `Swap ${selected.length}` : 'Swap'} primary disabled={busy || !selected.length || selected.length > state.deck.length} onPress={() => send({ type: 'exchange', cards: selected })} />
            </>
          ) : myTurn ? (
            <>
              {lead && <GameButton label="Pick lowest" disabled={busy} onPress={() => setSelected(lowest)} />}
              <GameButton label={busy ? '…' : selected.length > 1 ? `Play ${selected.length}` : 'Play'} primary disabled={busy || !check || !!check.error} onPress={() => send({ type: 'play', cards: selected })} />
            </>
          ) : null}
        </View>

        {active && (
          <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
            <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
          </View>
        )}
      </ScrollView>
      {toast && (
        <View style={styles.toastWrap} pointerEvents="none">
          <View style={styles.toast}>
            <Text style={styles.toastTitle}>Your turn!</Text>
            {toast !== 'Your turn!' && <Text style={styles.toastSub}>{toast}</Text>}
          </View>
        </View>
      )}
      {summaryModal}
      {exchangeModal}
    </View>
  )
}

const styles = StyleSheet.create({
  opponent: { flexDirection: 'row', minHeight: 46 },
  small: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  table: { alignSelf: 'stretch', maxWidth: 520, minHeight: 130, backgroundColor: '#1F5B45', borderRadius: 14, padding: 10, alignItems: 'center', justifyContent: 'center', gap: 6 },
  cardRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  trickRow: { flexDirection: 'row', gap: 18, justifyContent: 'center', flexWrap: 'wrap' },
  trickPlay: { alignItems: 'center', gap: 4 },
  trickName: { color: '#E8F2EC', fontSize: 12, fontWeight: '700' },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  handoffSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  modal: { backgroundColor: '#1F5B45', borderRadius: 16, padding: 18, gap: 14, alignItems: 'center', maxWidth: 420, width: '100%', alignSelf: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#fff' },
  modalText: { fontSize: 15, color: '#fff', textAlign: 'center' },
  totals: { alignSelf: 'stretch', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.3)', paddingTop: 10, gap: 2 },
  totalsRow: { color: '#fff', fontSize: 15 },
  toastWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  toast: { backgroundColor: 'rgba(28,28,28,0.92)', borderRadius: 16, paddingVertical: 18, paddingHorizontal: 22, maxWidth: 320, gap: 6, alignItems: 'center' },
  toastTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  toastSub: { color: '#eee', fontSize: 14, textAlign: 'center' },
})
