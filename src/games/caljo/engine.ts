// Caljo: each player has 12 face-down cards in 3 rows x 4 columns and tries to end each round
// with the lowest total. Deck: 150 cards (-2 x5, -1 x10, 0 x15, 1-12 x10 each).
//
// Round: both players flip 2 of their cards at the same time. Round 1 starts with whoever shows the
// higher sum (coin flip on a tie); later rounds start with whoever ended the previous round.
// Turn: draw the top of the discard pile (must swap it for one of your cards) or the top of the
// deck (swap it, or discard it and flip one of your face-down cards). A swapped-out card goes face
// up on the discard pile. Three matching face-up cards in a column are discarded.
// When a player has every card face up, the other player gets one last turn, then all cards are
// revealed and scored. The player who ended the round has their score doubled if it's positive and
// not strictly the lowest. The game ends when someone reaches the target (100); lowest total wins.
// A quick game is a single round.
//
// Grid slots: index = row * 4 + col (rows 0-2, cols 0-3). A cleared column's slots are null.

export type PlayerIndex = 0 | 1
export const ROWS = 3
export const COLS = 4
export const SLOTS = ROWS * COLS
export const TARGET = 100

export interface Slot {
  value: number
  up: boolean
}
export type Grid = (Slot | null)[]

export type CaljoMove =
  | { type: 'flip'; slot: number } // setup flips, and the flip after discarding a drawn card
  | { type: 'draw'; from: 'deck' | 'discard' }
  | { type: 'swap'; slot: number } // put the held card here; the old card goes to the discard pile
  | { type: 'discard' } // discard the card drawn from the deck (then flip a card)
  | { type: 'resign' }

export interface CaljoRecord {
  player: PlayerIndex
  type: 'flip' | 'draw' | 'swap' | 'discard' | 'clear' | 'round' | 'resign'
  slot?: number
  value?: number // card flipped, drawn, placed, or discarded
  from?: 'deck' | 'discard'
  column?: number // cleared column
}

export interface CaljoRound {
  round: number
  grids: [Grid, Grid] // final, fully revealed (after column clears)
  raw: [number, number]
  score: [number, number] // after doubling
  finisher: PlayerIndex
  doubled: boolean
}

export interface CaljoState {
  deck: number[]
  discard: number[] // bottom ... top
  grids: [Grid, Grid]
  phase: 'setup' | 'draw' | 'place' | 'flip'
  held: number | null
  heldFrom: 'deck' | 'discard' | null
  turn: PlayerIndex
  turnNumber: number
  firstStarter: PlayerIndex // coin flip, breaks a tie in round 1
  starter: PlayerIndex | null // who starts this round once setup is done (null in round 1: highest sum)
  finisher: PlayerIndex | null // who turned their last card up this round
  round: number
  quick: boolean // single-round game
  target: number
  totals: [number, number]
  results: CaljoRound[]
  history: CaljoRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'target' | 'quick' | 'resigned'
}

export type Rng = () => number

export function fullDeck(): number[] {
  const deck: number[] = []
  const add = (v: number, n: number) => {
    for (let i = 0; i < n; i++) deck.push(v)
  }
  add(-2, 5)
  add(-1, 10)
  add(0, 15)
  for (let v = 1; v <= 12; v++) add(v, 10)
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

function deal(state: CaljoState, rng: Rng): void {
  const deck = shuffle(fullDeck(), rng)
  const grid = (): Grid => deck.splice(0, SLOTS).map((value) => ({ value, up: false }))
  state.grids = [grid(), grid()]
  state.discard = [deck.pop()!]
  state.deck = deck
  state.phase = 'setup'
  state.held = null
  state.heldFrom = null
  state.finisher = null
}

export function newCaljoGame(quick = false, rng: Rng = Math.random): CaljoState {
  const state: CaljoState = {
    deck: [],
    discard: [],
    grids: [[], []],
    phase: 'setup',
    held: null,
    heldFrom: null,
    turn: 0,
    turnNumber: 0,
    firstStarter: 0,
    starter: null,
    finisher: null,
    round: 1,
    quick,
    target: TARGET,
    totals: [0, 0],
    results: [],
    history: [],
    status: 'active',
    winner: null,
  }
  deal(state, rng)
  return state
}

/** The coin flip: breaks a tie in round 1's "highest two cards start". */
export function setFirstPlayer(state: CaljoState, first: PlayerIndex): void {
  state.firstStarter = first
  state.turn = first
}

export const faceUpCount = (grid: Grid) => grid.filter((s) => s?.up).length
export const allUp = (grid: Grid) => grid.every((s) => s === null || s.up)
/** Sum of a grid's face-up cards. */
export const visibleSum = (grid: Grid) => grid.reduce((sum, s) => sum + (s?.up ? s.value : 0), 0)
const fullSum = (grid: Grid) => grid.reduce((sum, s) => sum + (s ? s.value : 0), 0)
export const columnOf = (slot: number) => slot % COLS

/** Players still flipping their 2 opening cards. */
export function setupPending(state: CaljoState): PlayerIndex[] {
  if (state.status !== 'active' || state.phase !== 'setup') return []
  return ([0, 1] as PlayerIndex[]).filter((p) => faceUpCount(state.grids[p]) < 2)
}

/** Discards any column of three matching face-up cards (onto the discard pile, after the swapped card). */
function clearColumns(state: CaljoState, player: PlayerIndex, record: boolean): void {
  const grid = state.grids[player]
  for (let c = 0; c < COLS; c++) {
    const col = [0, 1, 2].map((r) => grid[r * COLS + c])
    if (col.some((s) => !s || !s.up)) continue
    if (col.every((s) => s!.value === col[0]!.value)) {
      for (let r = 0; r < ROWS; r++) {
        state.discard.push(grid[r * COLS + c]!.value)
        grid[r * COLS + c] = null
      }
      if (record) state.history.push({ player, type: 'clear', column: c, value: col[0]!.value })
    }
  }
}

function endRound(state: CaljoState, rng: Rng): void {
  const finisher = state.finisher!
  for (const p of [0, 1] as PlayerIndex[]) {
    for (const s of state.grids[p]) if (s) s.up = true
    clearColumns(state, p, false)
  }
  const raw: [number, number] = [fullSum(state.grids[0]), fullSum(state.grids[1])]
  const other: PlayerIndex = finisher === 0 ? 1 : 0
  const doubled = raw[finisher] > 0 && raw[other] <= raw[finisher]
  const score: [number, number] = [...raw]
  if (doubled) score[finisher] *= 2
  state.totals = [state.totals[0] + score[0], state.totals[1] + score[1]]
  state.results.push({ round: state.round, grids: structuredClone(state.grids), raw, score, finisher, doubled })
  state.history.push({ player: finisher, type: 'round' })
  state.turnNumber += 1
  const [a, b] = state.totals
  if (state.quick || a >= state.target || b >= state.target) {
    state.status = 'finished'
    state.endReason = state.quick ? 'quick' : 'target'
    state.winner = a === b ? null : a < b ? 0 : 1
    state.held = null
    state.heldFrom = null
    return
  }
  state.round += 1
  state.starter = finisher
  deal(state, rng)
}

/** Ends the current player's turn: round end checks, then pass the turn. */
function endTurn(state: CaljoState, player: PlayerIndex, rng: Rng): void {
  const other: PlayerIndex = player === 0 ? 1 : 0
  state.held = null
  state.heldFrom = null
  if (state.finisher !== null && state.finisher !== player) {
    // That was the last turn after someone turned their final card up.
    endRound(state, rng)
    return
  }
  if (state.finisher === null && allUp(state.grids[player])) state.finisher = player
  state.turn = other
  state.turnNumber += 1
  state.phase = 'draw'
}

function drawFromDeck(state: CaljoState, rng: Rng): number {
  if (state.deck.length === 0) {
    // Reshuffle the discard pile, keeping its top card.
    const top = state.discard.pop()!
    state.deck = shuffle(state.discard, rng)
    state.discard = [top]
  }
  return state.deck.pop()!
}

export type CaljoResult = { ok: true; state: CaljoState } | { ok: false; error: string }

export function applyCaljoMove(state: CaljoState, player: PlayerIndex, move: CaljoMove, rng: Rng = Math.random): CaljoResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  const other: PlayerIndex = player === 0 ? 1 : 0
  const next = structuredClone(state)
  const grid = next.grids[player]

  if (move.type === 'resign') {
    next.history.push({ player, type: 'resign' })
    next.status = 'finished'
    next.winner = other
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }

  if (state.phase === 'setup') {
    // Both players flip two cards at the same time.
    if (move.type !== 'flip') return { ok: false, error: 'Flip two of your cards to start the round.' }
    if (faceUpCount(grid) >= 2) return { ok: false, error: 'You’ve flipped your two cards — waiting for your opponent.' }
    const slot = grid[move.slot]
    if (!slot || slot.up) return { ok: false, error: 'Pick a face-down card.' }
    slot.up = true
    next.history.push({ player, type: 'flip', slot: move.slot, value: slot.value })
    if (faceUpCount(next.grids[0]) === 2 && faceUpCount(next.grids[1]) === 2) {
      if (next.starter !== null) next.turn = next.starter
      else {
        const [a, b] = [visibleSum(next.grids[0]), visibleSum(next.grids[1])]
        next.turn = a === b ? next.firstStarter : a > b ? 0 : 1
      }
      next.phase = 'draw'
      next.turnNumber += 1
    }
    return { ok: true, state: next }
  }

  if (state.turn !== player) return { ok: false, error: "It's not your turn." }

  if (move.type === 'draw') {
    if (state.phase !== 'draw') return { ok: false, error: 'You already drew a card.' }
    if (move.from === 'discard') {
      if (next.discard.length === 0) return { ok: false, error: 'The discard pile is empty.' }
      next.held = next.discard.pop()!
    } else {
      next.held = drawFromDeck(next, rng)
    }
    next.heldFrom = move.from
    next.phase = 'place'
    next.history.push({ player, type: 'draw', from: move.from, value: next.held })
    return { ok: true, state: next }
  }

  if (move.type === 'swap') {
    if (state.phase !== 'place' || next.held === null) return { ok: false, error: 'Draw a card first.' }
    const slot = grid[move.slot]
    if (!slot) return { ok: false, error: 'Pick one of your cards.' }
    const old = slot.value
    grid[move.slot] = { value: next.held, up: true }
    next.discard.push(old)
    next.history.push({ player, type: 'swap', slot: move.slot, value: next.held })
    clearColumns(next, player, true)
    endTurn(next, player, rng)
    return { ok: true, state: next }
  }

  if (move.type === 'discard') {
    if (state.phase !== 'place' || next.held === null) return { ok: false, error: 'Draw a card first.' }
    if (state.heldFrom !== 'deck') return { ok: false, error: 'A card taken from the discard pile must be swapped in.' }
    if (allUp(grid)) return { ok: false, error: 'All your cards are face up — swap it for one of them.' }
    next.discard.push(next.held)
    next.history.push({ player, type: 'discard', value: next.held })
    next.held = null
    next.heldFrom = null
    next.phase = 'flip'
    return { ok: true, state: next }
  }

  // flip (after discarding a drawn card)
  if (state.phase !== 'flip') return { ok: false, error: state.phase === 'draw' ? 'Draw a card first.' : 'Swap or discard the card you drew.' }
  const slot = grid[move.slot]
  if (!slot || slot.up) return { ok: false, error: 'Pick a face-down card.' }
  slot.up = true
  next.history.push({ player, type: 'flip', slot: move.slot, value: slot.value })
  clearColumns(next, player, true)
  endTurn(next, player, rng)
  return { ok: true, state: next }
}
