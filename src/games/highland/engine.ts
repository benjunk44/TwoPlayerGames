// Highland Exploration: 5 routes, cards 2-10 plus 3 Backers per route (60 cards), 8-card hands.
// A turn is two moves: play a card (to your route, in rising order, or to that route's discard
// pile), then draw (deck, or the top of any discard pile except the one you just discarded to).
// The round ends when the last deck card is drawn. Scores add up across 1 or 3 rounds.
// Card ids: "<route>-<value>" for numbers ("2-7"), "<route>-b<k>" for Backers ("2-b1").

export type PlayerIndex = 0 | 1
export const ROUTES = [
  { name: 'Lochs', emoji: '🌊', color: '#2F6EA5' },
  { name: 'Glens', emoji: '🌲', color: '#2F7D4A' },
  { name: 'Moors', emoji: '🌸', color: '#7B4FA0' },
  { name: 'Peaks', emoji: '🏔️', color: '#6E7B8B' },
  { name: 'Ruins', emoji: '🏰', color: '#B5762E' },
] as const
export const HAND_SIZE = 8
export const CALLIE_HAND_SIZE = 10
export const CALLIE_FINAL_PLAYS = 2

/**
 * traditional: 8-card hands; the round ends when the last card is drawn.
 * callie ("Callie's Custom Ruleset"): 10-card hands; when the deck runs out each player makes 2 more
 * plays from their hand (no drawing); and each player has 1 mulligan per round, which lets them
 * put a card on their route ignoring the rising-order / Backers-first rules.
 */
export type HighlandRules = 'traditional' | 'callie'
export const START_COST = 20
export const BIG_ROUTE = 8
export const BIG_ROUTE_BONUS = 20

export type HighlandMove =
  | { type: 'play'; card: string; to: 'route' | 'discard'; mulligan?: boolean }
  | { type: 'draw'; from: 'deck' }
  | { type: 'draw'; from: 'discard'; route: number }
  | { type: 'undo' } // Callie's Custom: take back this turn's play before drawing
  | { type: 'resign' }

export interface HighlandRecord {
  player: PlayerIndex
  type: 'play' | 'draw' | 'resign' | 'round'
  card?: string
  to?: 'route' | 'discard'
  mulligan?: boolean
  from?: 'deck' | number
}

export interface HighlandRound {
  round: number
  routes: [number[], number[]] // per-route scores
  score: [number, number]
}

export interface HighlandState {
  deck: string[]
  hands: [string[], string[]]
  discards: string[][] // per route, bottom ... top
  routes: [string[][], string[][]] // routes[player][route]
  turn: PlayerIndex
  turnNumber: number
  phase: 'play' | 'draw' | 'final' // final: deck is empty, Callie's Custom last plays
  justDiscarded: number | null // route discarded to this turn (can't draw it straight back)
  round: number
  rounds: number // 1 or 3
  rules?: HighlandRules // missing on games created before rulesets existed = traditional
  mulligansUsed?: [boolean, boolean] // this round (Callie's Custom)
  finalPlays?: [number, number] // plays left once the deck is empty (Callie's Custom)
  lastDrawn?: [string | null, string | null] // each player's most recent draw (highlighted until they play)
  starter: PlayerIndex // who started this round (alternates)
  totals: [number, number]
  results: HighlandRound[]
  history: HighlandRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'rounds' | 'resigned'
}

export type Rng = () => number

export const routeOf = (c: string) => Number(c.split('-')[0])
export const isBacker = (c: string) => c.split('-')[1].startsWith('b')
export const valueOf = (c: string) => (isBacker(c) ? 0 : Number(c.split('-')[1]))

export function fullDeck(): string[] {
  const deck: string[] = []
  for (let r = 0; r < ROUTES.length; r++) {
    for (let k = 0; k < 3; k++) deck.push(`${r}-b${k}`)
    for (let v = 2; v <= 10; v++) deck.push(`${r}-${v}`)
  }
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

export const rulesOf = (state: HighlandState): HighlandRules => state.rules ?? 'traditional'

function deal(state: HighlandState, rng: Rng): void {
  const deck = shuffle(fullDeck(), rng)
  const size = rulesOf(state) === 'callie' ? CALLIE_HAND_SIZE : HAND_SIZE
  state.hands = [deck.splice(0, size), deck.splice(0, size)]
  if (rulesOf(state) === 'callie') {
    state.mulligansUsed = [false, false]
    state.finalPlays = [CALLIE_FINAL_PLAYS, CALLIE_FINAL_PLAYS]
  }
  state.deck = deck
  state.discards = ROUTES.map(() => [])
  state.routes = [ROUTES.map(() => []), ROUTES.map(() => [])]
  state.phase = 'play'
  state.justDiscarded = null
  state.lastDrawn = [null, null]
  state.turn = state.starter
}

export function newHighlandGame(rounds = 3, rng: Rng = Math.random, rules: HighlandRules = 'traditional'): HighlandState {
  const state: HighlandState = {
    deck: [],
    hands: [[], []],
    discards: [],
    routes: [[], []],
    turn: 0,
    turnNumber: 0,
    phase: 'play',
    justDiscarded: null,
    round: 1,
    rounds: rounds === 1 ? 1 : 3,
    rules,
    starter: 0,
    totals: [0, 0],
    results: [],
    history: [],
    status: 'active',
    winner: null,
  }
  deal(state, rng)
  return state
}

export function setFirstPlayer(state: HighlandState, first: PlayerIndex): void {
  state.starter = first
  state.turn = first
}

/** Score of one route: (sum - 20) x (1 + backers), +20 for 8+ cards. Unstarted routes score 0. */
export function routeScore(cards: string[]): number {
  if (cards.length === 0) return 0
  const backers = cards.filter(isBacker).length
  const sum = cards.reduce((s, c) => s + valueOf(c), 0)
  return (sum - START_COST) * (1 + backers) + (cards.length >= BIG_ROUTE ? BIG_ROUTE_BONUS : 0)
}

/** Can `card` go on top of this route? */
export function canPlayOnRoute(route: string[], card: string): boolean {
  const numbers = route.filter((c) => !isBacker(c))
  if (isBacker(card)) return numbers.length === 0
  const highest = numbers.length ? Math.max(...numbers.map(valueOf)) : 0
  return valueOf(card) > highest
}

export type HighlandResult = { ok: true; state: HighlandState } | { ok: false; error: string }

function endRound(state: HighlandState, rng: Rng): void {
  const routes: [number[], number[]] = [state.routes[0].map(routeScore), state.routes[1].map(routeScore)]
  const score: [number, number] = [routes[0].reduce((a, b) => a + b, 0), routes[1].reduce((a, b) => a + b, 0)]
  state.totals = [state.totals[0] + score[0], state.totals[1] + score[1]]
  state.results.push({ round: state.round, routes, score })
  state.history.push({ player: state.turn, type: 'round' })
  if (state.round >= state.rounds) {
    state.status = 'finished'
    state.endReason = 'rounds'
    const [a, b] = state.totals
    state.winner = a === b ? null : a > b ? 0 : 1
    return
  }
  state.round += 1
  state.starter = state.starter === 0 ? 1 : 0
  deal(state, rng)
  state.turnNumber += 1
}

export function applyHighlandMove(state: HighlandState, player: PlayerIndex, move: HighlandMove, rng: Rng = Math.random): HighlandResult {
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

  if (move.type === 'undo') {
    if (rulesOf(state) !== 'callie') return { ok: false, error: 'Undo is only in Callie’s Custom Ruleset.' }
    const last = next.history[next.history.length - 1]
    if (state.phase !== 'draw' || !last || last.player !== player || last.type !== 'play' || !last.card) {
      return { ok: false, error: 'You can only undo a play before you draw.' }
    }
    const card = last.card
    const r = routeOf(card)
    const pile = last.to === 'route' ? next.routes[player][r] : next.discards[r]
    if (pile[pile.length - 1] !== card) return { ok: false, error: 'That play can’t be undone.' }
    pile.pop()
    next.hands[player].push(card)
    if (last.mulligan && next.mulligansUsed) next.mulligansUsed[player] = false
    next.history.pop()
    next.justDiscarded = null
    next.phase = 'play'
    return { ok: true, state: next }
  }

  if (move.type === 'play') {
    if (state.phase === 'draw') return { ok: false, error: 'Draw a card to finish your turn.' }
    const hand = next.hands[player]
    const at = hand.indexOf(move.card)
    if (at === -1) return { ok: false, error: "That card isn't in your hand." }
    const r = routeOf(move.card)
    if (move.mulligan) {
      if (rulesOf(state) !== 'callie') return { ok: false, error: 'Mulligans are only in Callie’s Custom Ruleset.' }
      if (next.mulligansUsed?.[player]) return { ok: false, error: 'You already used your mulligan this round.' }
      if (move.to !== 'route') return { ok: false, error: 'A mulligan puts a card on one of your routes.' }
    }
    if (move.to === 'route') {
      if (move.mulligan) {
        next.mulligansUsed![player] = true
      } else if (!canPlayOnRoute(next.routes[player][r], move.card)) {
        return {
          ok: false,
          error: isBacker(move.card)
            ? 'Backers must be played before any numbers on that route.'
            : 'Cards on a route must go up — this one is too low.',
        }
      }
      next.routes[player][r].push(move.card)
      next.justDiscarded = null
    } else {
      next.discards[r].push(move.card)
      next.justDiscarded = r
    }
    hand.splice(at, 1)
    if (next.lastDrawn) next.lastDrawn[player] = null
    next.history.push({ player, type: 'play', card: move.card, to: move.to, ...(move.mulligan ? { mulligan: true } : {}) })
    if (state.phase === 'final') {
      // Callie's Custom last plays: no drawing; alternate until both have used theirs.
      next.justDiscarded = null
      next.finalPlays![player] -= 1
      const left = next.finalPlays!
      if (left[other] > 0 && next.hands[other].length > 0) {
        next.turn = other
        next.turnNumber += 1
      } else if (left[player] <= 0 || next.hands[player].length === 0) {
        endRound(next, rng)
      }
      return { ok: true, state: next }
    }
    next.phase = 'draw'
    return { ok: true, state: next }
  }

  // draw
  if (state.phase !== 'draw') return { ok: false, error: state.phase === 'final' ? 'The deck is empty — play a card.' : 'Play or discard a card first.' }
  let drawn: string
  if (move.from === 'deck') {
    if (next.deck.length === 0) return { ok: false, error: 'The deck is empty.' }
    drawn = next.deck.pop()!
  } else {
    const pile = next.discards[move.route]
    if (!pile || pile.length === 0) return { ok: false, error: 'That discard pile is empty.' }
    if (move.route === state.justDiscarded) return { ok: false, error: "You can't take back the card you just discarded." }
    drawn = pile.pop()!
  }
  next.hands[player].push(drawn)
  next.lastDrawn = next.lastDrawn ?? [null, null]
  next.lastDrawn[player] = drawn
  next.history.push({ player, type: 'draw', from: move.from === 'deck' ? 'deck' : move.route })
  next.justDiscarded = null
  if (next.deck.length === 0 && rulesOf(state) === 'callie') {
    next.phase = 'final'
    next.turn = other
    next.turnNumber += 1
  } else if (next.deck.length === 0) {
    endRound(next, rng)
  } else {
    next.turn = other
    next.turnNumber += 1
    next.phase = 'play'
  }
  return { ok: true, state: next }
}
