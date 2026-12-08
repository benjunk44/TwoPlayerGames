// Rummy 500 for two players: 52 cards + 2 wild jokers, 13-card hands, first to 500.
//
// A turn is several moves: draw (stock, or any discard plus everything above it), then any
// number of melds / lay-offs, then a discard. Going out requires a final discard.
// Card ids: rank + suit ("AS", "TH", "QD", "7C"), jokers "X1" / "X2".

export type PlayerIndex = 0 | 1
export const HAND_SIZE = 13
export const TARGET = 500
export const SUITS = ['S', 'H', 'D', 'C'] as const
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const

export interface MeldCard {
  card: string
  owner: PlayerIndex // who laid it down (scores its points)
  rank: number // position: 1-14 for runs (ace low = 1, ace high = 14), the set's rank for sets
  turn?: number // turnNumber when it was laid down (for highlighting recent plays)
}

export interface Meld {
  id: number
  kind: 'set' | 'run'
  suit?: string // runs
  cards: MeldCard[] // runs are kept in rank order
}

export type RummyMove =
  | { type: 'draw'; from: 'stock' }
  | { type: 'draw'; from: 'discard'; index: number }
  | { type: 'meld'; cards: string[] }
  | { type: 'layoff'; meldId: number; cards: string[] }
  | { type: 'discard'; card: string }
  | { type: 'undo' } // take back this turn's most recent meld or lay-off
  | { type: 'resign' }

export interface RummyRecord {
  player: PlayerIndex
  type: RummyMove['type'] | 'round'
  cards?: string[]
  from?: 'stock' | 'discard'
  count?: number
  meldId?: number // meld created / extended (for undo)
  clearedMustMeld?: string // the must-meld card this move used up (restored on undo)
}

export interface RoundSummary {
  round: number
  melded: [number, number]
  inHand: [number, number]
  score: [number, number]
  wentOut: PlayerIndex | null // null = stock ran out
  // Snapshot of how the round ended, so it can be shown before the next deal.
  melds?: Meld[]
  hands?: [string[], string[]]
  lastDiscard?: string
}

export interface RummyState {
  deck: string[]
  discard: string[] // bottom ... top
  hands: [string[], string[]]
  melds: Meld[]
  nextMeldId: number
  turn: PlayerIndex
  turnNumber: number // increments when the turn passes (used to show the pass-the-phone screen)
  phase: 'draw' | 'play'
  mustMeld: string | null // deepest card taken from the discard pile, must be melded this turn
  justDrawn?: string[] | null // the card(s) the player to move drew this turn (highlighted in their hand)
  round: number
  dealer: PlayerIndex
  totals: [number, number]
  lastRound: RoundSummary | null
  roundScores?: { round: number; score: [number, number] }[] // every finished round, in order
  history: RummyRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'target' | 'resigned'
}

export type Rng = () => number

// ---------- cards ----------

export const isJoker = (c: string) => c.startsWith('X')
export const suitOf = (c: string) => c[1]
export const rankOf = (c: string) => RANKS.indexOf(c[0] as (typeof RANKS)[number]) + 1 // A=1 ... K=13

export function fullDeck(): string[] {
  const deck: string[] = ['X1', 'X2']
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s)
  return deck
}

/** Points for a card in a meld at a given position (ace low in a run is worth 5). */
export function meldPoints(card: string, position: number, kind: 'set' | 'run'): number {
  if (isJoker(card)) return 15
  const r = rankOf(card)
  if (r === 1) return kind === 'run' && position === 1 ? 5 : 15
  return r >= 10 ? 10 : r
}

/** Penalty for a card left in hand. */
export function handPoints(card: string): number {
  if (isJoker(card)) return 15
  const r = rankOf(card)
  return r === 1 ? 15 : r >= 10 ? 10 : r
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function deal(state: RummyState, rng: Rng): void {
  const deck = shuffle(fullDeck(), rng)
  state.hands = [deck.splice(0, HAND_SIZE), deck.splice(0, HAND_SIZE)]
  state.discard = [deck.pop()!]
  state.deck = deck
  state.melds = []
  state.mustMeld = null
  state.justDrawn = null
  state.phase = 'draw'
  state.turn = state.dealer === 0 ? 1 : 0 // the non-dealer starts
}

export function newRummyGame(rng: Rng = Math.random): RummyState {
  const state: RummyState = {
    deck: [],
    discard: [],
    hands: [[], []],
    melds: [],
    nextMeldId: 1,
    turn: 0,
    turnNumber: 0,
    phase: 'draw',
    mustMeld: null,
    round: 1,
    dealer: 1,
    totals: [0, 0],
    lastRound: null,
    history: [],
    status: 'active',
    winner: null,
  }
  deal(state, rng)
  return state
}

/** The game layer flips a coin for who starts; keep the dealer consistent with that. */
export function setFirstPlayer(state: RummyState, first: PlayerIndex): void {
  state.turn = first
  state.dealer = first === 0 ? 1 : 0
}

// ---------- meld validation ----------

interface Arranged {
  kind: 'set' | 'run'
  suit?: string
  cards: { card: string; rank: number }[]
}

/** Arrange cards as a run. `fixed` cards already have positions (existing meld). */
function arrangeRun(fixed: { card: string; rank: number }[], loose: string[]): Arranged | null {
  const naturals = loose.filter((c) => !isJoker(c))
  const jokers = loose.filter(isJoker)
  const suits = new Set([...fixed.filter((f) => !isJoker(f.card)).map((f) => suitOf(f.card)), ...naturals.map(suitOf)])
  if (suits.size > 1) return null
  const suit = [...suits][0]
  if (!suit) return null

  const aces = naturals.filter((c) => rankOf(c) === 1)
  const options = aces.length ? [1, 14] : [1]
  for (const aceAt of options) {
    const placed = [...fixed, ...naturals.map((c) => ({ card: c, rank: rankOf(c) === 1 ? aceAt : rankOf(c) }))]
    const positions = placed.map((p) => p.rank)
    if (new Set(positions).size !== positions.length) continue
    let lo = Math.min(...positions)
    let hi = Math.max(...positions)
    if (lo === 1 && hi === 14) continue
    const gaps: number[] = []
    for (let r = lo; r <= hi; r++) if (!positions.includes(r)) gaps.push(r)
    if (gaps.length > jokers.length) continue
    const jokerSpots = [...gaps]
    let extra = jokers.length - gaps.length
    while (extra > 0 && hi < (lo === 1 ? 13 : 14)) {
      jokerSpots.push(++hi)
      extra--
    }
    while (extra > 0 && lo > (hi === 14 ? 2 : 1)) {
      jokerSpots.push(--lo)
      extra--
    }
    if (extra > 0) continue
    const cards = [...placed, ...jokers.map((j, k) => ({ card: j, rank: jokerSpots[k] }))].sort((a, b) => a.rank - b.rank)
    if (cards.length < 3) continue
    return { kind: 'run', suit, cards }
  }
  return null
}

function arrangeSet(existingRank: number | null, existingCount: number, loose: string[]): Arranged | null {
  const naturals = loose.filter((c) => !isJoker(c))
  const ranks = new Set(naturals.map(rankOf))
  if (existingRank !== null) ranks.add(existingRank)
  if (ranks.size !== 1) return null
  const rank = [...ranks][0]
  const total = existingCount + loose.length
  if (total < 3 || total > 4) return null
  return { kind: 'set', cards: loose.map((c) => ({ card: c, rank })) }
}

/** How a group of cards would form a new meld, or null if it can't. */
export function arrangeMeld(cards: string[]): Arranged | null {
  if (cards.length < 3 || cards.filter((c) => !isJoker(c)).length === 0) return null
  const naturals = cards.filter((c) => !isJoker(c))
  const sameRank = new Set(naturals.map(rankOf)).size === 1
  // A lone natural card plus jokers is treated as a set; otherwise prefer whichever is valid.
  if (sameRank) {
    const set = arrangeSet(null, 0, cards)
    if (set) return set
  }
  return arrangeRun([], cards)
}

/** How cards would extend an existing meld, or null. */
export function arrangeLayoff(meld: Meld, cards: string[]): Arranged | null {
  if (cards.length === 0) return null
  if (meld.kind === 'set') return arrangeSet(meld.cards[0].rank, meld.cards.length, cards)
  const run = arrangeRun(meld.cards.map(({ card, rank }) => ({ card, rank })), cards)
  if (!run) return null
  // Only return the new cards' positions.
  return { ...run, cards: run.cards.filter((c) => cards.includes(c.card)) }
}

/**
 * Could `card` be melded right away from `hand` (which includes it), either as part of a new
 * set or run, or laid off on a meld already on the table?
 */
export function canUseCard(card: string, hand: string[], melds: Meld[]): boolean {
  if (melds.some((m) => arrangeLayoff(m, [card]))) return true
  const jokers = hand.filter(isJoker).length
  if (isJoker(card)) return hand.length >= 3
  const rank = rankOf(card)
  const sameRank = hand.filter((c) => !isJoker(c) && rankOf(c) === rank).length
  if (sameRank + jokers >= 3) return true
  const suit = suitOf(card)
  const have = new Set<number>()
  for (const c of hand) {
    if (isJoker(c) || suitOf(c) !== suit) continue
    const r = rankOf(c)
    have.add(r)
    if (r === 1) have.add(14)
  }
  const positions = rank === 1 ? [1, 14] : [rank]
  for (const pos of positions) {
    // Any 3-long window containing this card, within A-K (1-13) or 2-A (2-14).
    for (let start = pos - 2; start <= pos; start++) {
      if (start < 1 || start + 2 > 14) continue
      let missing = 0
      for (let r = start; r < start + 3; r++) if (!have.has(r)) missing++
      if (missing <= jokers) return true
    }
  }
  return false
}

// ---------- moves ----------

export type RummyResult = { ok: true; state: RummyState } | { ok: false; error: string }

function removeFromHand(hand: string[], cards: string[]): string[] | null {
  const left = [...hand]
  for (const c of cards) {
    const i = left.indexOf(c)
    if (i === -1) return null
    left.splice(i, 1)
  }
  return left
}

function endRound(state: RummyState, wentOut: PlayerIndex | null, rng: Rng): void {
  const melded: [number, number] = [0, 0]
  for (const m of state.melds) for (const mc of m.cards) melded[mc.owner] += meldPoints(mc.card, mc.rank, m.kind)
  const inHand: [number, number] = [
    state.hands[0].reduce((s, c) => s + handPoints(c), 0),
    state.hands[1].reduce((s, c) => s + handPoints(c), 0),
  ]
  const score: [number, number] = [melded[0] - inHand[0], melded[1] - inHand[1]]
  state.totals = [state.totals[0] + score[0], state.totals[1] + score[1]]
  state.roundScores = [...(state.roundScores ?? []), { round: state.round, score }]
  state.lastRound = {
    round: state.round,
    melded,
    inHand,
    score,
    wentOut,
    melds: structuredClone(state.melds),
    hands: [[...state.hands[0]], [...state.hands[1]]],
    lastDiscard: state.discard[state.discard.length - 1],
  }
  state.history.push({ player: wentOut ?? state.turn, type: 'round' })

  const [a, b] = state.totals
  if (a >= TARGET || b >= TARGET) {
    state.status = 'finished'
    state.endReason = 'target'
    state.winner = a === b ? null : a > b ? 0 : 1
    return
  }
  state.round += 1
  state.dealer = state.dealer === 0 ? 1 : 0
  deal(state, rng)
  state.turnNumber += 1
}

export function applyRummyMove(state: RummyState, player: PlayerIndex, move: RummyMove, rng: Rng = Math.random): RummyResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  const other: PlayerIndex = player === 0 ? 1 : 0
  const next = structuredClone(state)

  if (move.type === 'resign') {
    next.history.push({ player, type: 'resign' })
    next.status = 'finished'
    next.winner = other
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }
  if (state.turn !== player) return { ok: false, error: "It's not your turn." }
  const hand = next.hands[player]

  if (move.type === 'undo') {
    const last = next.history[next.history.length - 1]
    if (state.phase !== 'play' || !last || last.player !== player || (last.type !== 'meld' && last.type !== 'layoff')) {
      return { ok: false, error: 'Nothing to undo — only melds and lay-offs this turn can be taken back.' }
    }
    const meld = next.melds.find((m) => m.id === last.meldId)
    const cards = last.cards ?? []
    if (!meld || !cards.every((c) => meld.cards.some((mc) => mc.card === c && mc.owner === player))) {
      return { ok: false, error: 'That move can’t be undone.' }
    }
    meld.cards = meld.cards.filter((mc) => !cards.includes(mc.card))
    if (meld.cards.length === 0) next.melds = next.melds.filter((m) => m.id !== meld.id)
    hand.push(...cards)
    if (last.clearedMustMeld) next.mustMeld = last.clearedMustMeld
    next.history.pop()
    return { ok: true, state: next }
  }

  switch (move.type) {
    case 'draw': {
      if (state.phase !== 'draw') return { ok: false, error: 'You already drew this turn.' }
      if (move.from === 'stock') {
        if (next.deck.length === 0) return { ok: false, error: 'The stock is empty.' }
        const card = next.deck.pop()!
        hand.push(card)
        next.justDrawn = [card]
        next.history.push({ player, type: 'draw', from: 'stock' })
      } else {
        const i = move.index
        if (!Number.isInteger(i) || i < 0 || i >= next.discard.length) return { ok: false, error: 'Pick a card from the discard pile.' }
        const taken = next.discard.slice(i)
        if (taken.length > 1 && !canUseCard(taken[0], [...hand, ...taken], next.melds)) {
          return { ok: false, error: `You can only take the ${cardName(taken[0])} if you can meld it this turn.` }
        }
        next.discard.splice(i)
        hand.push(...taken)
        next.justDrawn = taken
        if (taken.length > 1) next.mustMeld = taken[0]
        next.history.push({ player, type: 'draw', from: 'discard', cards: taken })
      }
      next.phase = 'play'
      return { ok: true, state: next }
    }
    case 'meld':
    case 'layoff': {
      if (state.phase !== 'play') return { ok: false, error: 'Draw a card first.' }
      const left = removeFromHand(hand, move.cards)
      if (!left) return { ok: false, error: "Those cards aren't in your hand." }
      if (left.length === 0) return { ok: false, error: 'Keep one card — you need a final discard to go out.' }
      let arranged: Arranged | null
      let meld: Meld
      if (move.type === 'meld') {
        arranged = arrangeMeld(move.cards)
        if (!arranged) return { ok: false, error: "That's not a valid set or run." }
        meld = { id: next.nextMeldId++, kind: arranged.kind, ...(arranged.suit ? { suit: arranged.suit } : {}), cards: [] }
        next.melds.push(meld)
      } else {
        const target = next.melds.find((m) => m.id === move.meldId)
        if (!target) return { ok: false, error: 'Pick a meld on the table.' }
        arranged = arrangeLayoff(target, move.cards)
        if (!arranged) return { ok: false, error: "Those cards don't fit on that meld." }
        meld = target
      }
      for (const { card, rank } of arranged.cards) meld.cards.push({ card, owner: player, rank, turn: next.turnNumber })
      if (meld.kind === 'run') meld.cards.sort((a, b) => a.rank - b.rank)
      next.hands[player] = left
      const cleared = next.mustMeld && move.cards.includes(next.mustMeld) ? next.mustMeld : undefined
      if (cleared) next.mustMeld = null
      next.history.push({ player, type: move.type, cards: move.cards, meldId: meld.id, ...(cleared ? { clearedMustMeld: cleared } : {}) })
      return { ok: true, state: next }
    }
    case 'discard': {
      if (state.phase !== 'play') return { ok: false, error: 'Draw a card first.' }
      if (next.mustMeld) return { ok: false, error: `You must meld the ${cardName(next.mustMeld)} you picked up first.` }
      const left = removeFromHand(hand, [move.card])
      if (!left) return { ok: false, error: "That card isn't in your hand." }
      next.hands[player] = left
      next.justDrawn = null
      next.discard.push(move.card)
      next.history.push({ player, type: 'discard', cards: [move.card] })
      if (left.length === 0) {
        endRound(next, player, rng)
      } else if (next.deck.length === 0) {
        endRound(next, null, rng)
      } else {
        next.turn = other
        next.turnNumber += 1
        next.phase = 'draw'
      }
      return { ok: true, state: next }
    }
  }
}

export function cardName(c: string): string {
  if (isJoker(c)) return 'joker'
  const names: Record<string, string> = { A: 'A', T: '10', J: 'J', Q: 'Q', K: 'K' }
  const suit: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' }
  return `${names[c[0]] ?? c[0]}${suit[c[1]]}`
}
