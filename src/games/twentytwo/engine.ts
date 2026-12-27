// Twenty-Two: a trick-taking game where suits don't matter and you try NOT to win the last trick.
// 52 cards, Aces high down to 2s. Each hand: deal 7 each; each player (non-dealer first) may once
// swap any number of cards with the stock. The non-dealer leads a single card or a set of equal
// rank (always keeping at least one card back). The other player must play the same number of
// cards: either cards that all match or beat the lead's rank (they needn't match each other, so
// Q + A answers 10 + 10), or their lowest cards. The
// higher play wins (a tie goes to the later play) and leads next. Whoever wins the last trick
// keeps their final card as a penalty (A = 11, K/Q/J = 10, others face value) and deals next; the
// next hand deals that many cards each (the first hand deals 7). If the last trick is a tie (same
// rank), BOTH players keep their card as a penalty;
// penalty cards are out of the deck for later hands. Reaching 22 penalty points knocks you out.
// Cards: "<rank><suit>", rank in 23456789TJQKA, suit in SHDC (same ids as Rummy's cards).

export type PlayerIndex = 0 | 1
export const HAND_SIZE = 7
export const KNOCKOUT = 22
export const RANKS = '23456789TJQKA'
export const SUITS = 'SHDC'

export const rankOf = (c: string) => RANKS.indexOf(c[0]) + 2 // 2..14
export function cardPoints(c: string): number {
  const r = rankOf(c)
  return r === 14 ? 11 : r >= 11 ? 10 : r
}

export type TwentyTwoMove =
  | { type: 'exchange'; cards: string[] } // [] keeps the hand
  | { type: 'play'; cards: string[] }
  | { type: 'resign' }

export interface Play {
  player: PlayerIndex
  cards: string[]
  beat?: boolean // follower matched or beat the lead
}

export interface TwentyTwoRecord {
  player: PlayerIndex
  type: 'exchange' | 'play' | 'trick' | 'hand' | 'resign'
  cards?: string[]
  count?: number // exchanged
  out?: string[] // exchange: cards traded in
  got?: string[] // exchange: cards drawn in their place
  beat?: boolean
}

export interface HandResult {
  hand: number
  loser: PlayerIndex // took the last trick (on a tie: the player who played second)
  tie?: boolean // last trick tied: both players took a penalty
  card: string
  points: number
  lastTrick: Play[]
}

export interface TwentyTwoState {
  deck: string[] // stock
  hands: [string[], string[]]
  dealer: PlayerIndex
  turn: PlayerIndex
  turnNumber: number
  phase: 'exchange' | 'play'
  exchanged: [boolean, boolean]
  trick: Play[] // current trick, in order
  lastTrick: { plays: Play[]; winner: PlayerIndex } | null // previous trick this hand
  penalties: [string[], string[]]
  points: [number, number]
  hand: number
  handSize?: number // cards dealt each this hand (missing on older games = 7)
  results: HandResult[]
  history: TwentyTwoRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'knockout' | 'resigned'
}

export type Rng = () => number

export function fullDeck(): string[] {
  const deck: string[] = []
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s)
  return deck
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const sortHand = (cards: string[]) => [...cards].sort((a, b) => rankOf(a) - rankOf(b) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]))
const other = (p: PlayerIndex): PlayerIndex => (p === 0 ? 1 : 0)

function deal(state: TwentyTwoState, rng: Rng): void {
  const out = new Set([...state.penalties[0], ...state.penalties[1]])
  const deck = shuffle(fullDeck().filter((c) => !out.has(c)), rng)
  const size = state.handSize ?? HAND_SIZE
  state.hands = [deck.splice(0, size), deck.splice(0, size)]
  state.deck = deck
  state.phase = 'exchange'
  state.exchanged = [false, false]
  state.trick = []
  state.lastTrick = null
  state.turn = other(state.dealer) // left of the dealer goes first
}

export function newTwentyTwoGame(rng: Rng = Math.random): TwentyTwoState {
  const state: TwentyTwoState = {
    deck: [],
    hands: [[], []],
    dealer: 1,
    turn: 0,
    turnNumber: 0,
    phase: 'exchange',
    exchanged: [false, false],
    trick: [],
    lastTrick: null,
    penalties: [[], []],
    points: [0, 0],
    hand: 1,
    handSize: HAND_SIZE,
    results: [],
    history: [],
    status: 'active',
    winner: null,
  }
  deal(state, rng)
  return state
}

/** The coin flip decides who goes first (the other player deals). */
export function setFirstPlayer(state: TwentyTwoState, first: PlayerIndex): void {
  state.dealer = other(first)
  state.turn = first
}

const sameRank = (cards: string[]) => cards.every((c) => c[0] === cards[0][0])
/** Are these exactly the lowest `cards.length` cards of the hand (by rank)? */
function areLowest(hand: string[], cards: string[]): boolean {
  const lowest = sortHand(hand).slice(0, cards.length).map(rankOf)
  const chosen = cards.map(rankOf).sort((a, b) => a - b)
  return lowest.every((r, i) => r === chosen[i])
}

/** Why `cards` can't be played now, or null if they can. Also says whether a follow beats the lead. */
export function checkPlay(state: TwentyTwoState, player: PlayerIndex, cards: string[]): { error: string | null; beat?: boolean } {
  const hand = state.hands[player]
  if (cards.length === 0) return { error: 'Pick at least one card.' }
  if (new Set(cards).size !== cards.length || cards.some((c) => !hand.includes(c))) return { error: "Those cards aren't in your hand." }
  if (state.trick.length === 0) {
    if (!sameRank(cards)) return { error: 'Lead one card, or several of the same rank.' }
    if (hand.length > 1 && cards.length >= hand.length) return { error: 'Keep at least one card back for the last trick.' }
    return { error: null }
  }
  const lead = state.trick[0]
  if (cards.length !== lead.cards.length) {
    return { error: `Play ${lead.cards.length} card${lead.cards.length > 1 ? 's' : ''} to match the lead.` }
  }
  // Every card must match or beat the lead's rank; they don't have to match each other.
  const beat = cards.every((c) => rankOf(c) >= rankOf(lead.cards[0]))
  if (beat) return { error: null, beat: true }
  if (areLowest(hand, cards)) return { error: null, beat: false }
  return {
    error:
      cards.length > 1
        ? `Each card must match or beat the lead, or play your ${cards.length} lowest cards.`
        : 'Match or beat that card, or play your lowest card.',
  }
}

export type TwentyTwoResult = { ok: true; state: TwentyTwoState } | { ok: false; error: string }

export function applyTwentyTwoMove(state: TwentyTwoState, player: PlayerIndex, move: TwentyTwoMove, rng: Rng = Math.random): TwentyTwoResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  const next = structuredClone(state)

  if (move.type === 'resign') {
    next.history.push({ player, type: 'resign' })
    next.status = 'finished'
    next.winner = other(player)
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }
  if (state.turn !== player) return { ok: false, error: "It's not your turn." }

  if (move.type === 'exchange') {
    if (state.phase !== 'exchange') return { ok: false, error: 'The exchange is over.' }
    const hand = next.hands[player]
    if (new Set(move.cards).size !== move.cards.length || move.cards.some((c) => !hand.includes(c))) {
      return { ok: false, error: "Those cards aren't in your hand." }
    }
    if (move.cards.length > next.deck.length) return { ok: false, error: `Only ${next.deck.length} cards left to draw.` }
    const got = next.deck.splice(0, move.cards.length)
    next.hands[player] = hand.filter((c) => !move.cards.includes(c)).concat(got)
    next.exchanged[player] = true
    next.history.push({ player, type: 'exchange', count: move.cards.length, out: [...move.cards], got })
    next.turnNumber += 1
    if (next.exchanged[0] && next.exchanged[1]) {
      next.phase = 'play'
      next.turn = other(next.dealer)
    } else next.turn = other(player)
    return { ok: true, state: next }
  }

  // play
  if (state.phase !== 'play') return { ok: false, error: 'Swap cards or keep your hand first.' }
  const { error, beat } = checkPlay(state, player, move.cards)
  if (error) return { ok: false, error }
  next.hands[player] = next.hands[player].filter((c) => !move.cards.includes(c))
  const play: Play = { player, cards: [...move.cards], ...(beat !== undefined ? { beat } : {}) }
  next.trick.push(play)
  next.history.push({ player, type: 'play', cards: [...move.cards], ...(beat !== undefined ? { beat } : {}) })
  next.turnNumber += 1

  if (next.trick.length < 2) {
    next.turn = other(player)
    return { ok: true, state: next }
  }

  // Trick complete: the follower wins by matching or beating (a tie goes to the later play).
  const leader = next.trick[0].player
  const winner = next.trick[1].beat ? next.trick[1].player : leader
  next.history.push({ player: winner, type: 'trick' })
  const plays = next.trick
  next.trick = []

  if (next.hands[0].length > 0) {
    next.lastTrick = { plays, winner }
    next.turn = winner
    return { ok: true, state: next }
  }

  // Last trick: the winner keeps their final card as a penalty. A tie penalizes both players.
  const tie = rankOf(plays[0].cards[0]) === rankOf(plays[1].cards[0])
  const card = plays.find((p) => p.player === winner)!.cards[0]
  const points = cardPoints(card)
  for (const p of plays) {
    if (!tie && p.player !== winner) continue
    next.penalties[p.player].push(p.cards[0])
    next.points[p.player] += cardPoints(p.cards[0])
  }
  next.results.push({ hand: next.hand, loser: winner, card, points, lastTrick: plays, ...(tie ? { tie: true } : {}) })
  next.history.push({ player: winner, type: 'hand', cards: tie ? plays.map((p) => p.cards[0]) : [card] })
  next.lastTrick = { plays, winner }
  const [a, b] = next.points
  if (a >= KNOCKOUT || b >= KNOCKOUT) {
    // Out at 22. If a tie puts you both over, the lower total wins; equal totals are a tie.
    next.status = 'finished'
    next.endReason = 'knockout'
    next.winner = a === b ? null : a < b ? 0 : 1
    return { ok: true, state: next }
  }
  next.hand += 1
  // The player who took the last trick deals next; after a tie, the deal just passes along.
  next.dealer = tie ? other(next.dealer) : winner
  next.handSize = points // ...and the penalty card's value is the next hand's size
  deal(next, rng)
  return { ok: true, state: next }
}
