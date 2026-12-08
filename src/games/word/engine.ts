// Pure rules engine for Tile Words: (state, move) -> new state. No UI, no network.
import {
  BLANK,
  BOARD_SIZE,
  BONUS_SQUARES,
  CENTER,
  FULL_RACK_BONUS,
  RACK_SIZE,
  fullBag,
  letterPoints,
} from './rules'

export type PlayerIndex = 0 | 1

export interface BoardTile {
  letter: string // A-Z (for a blank, the letter it stands for)
  blank: boolean
}

export interface Placement {
  index: number // 0..224, row * 15 + col
  letter: string // A-Z
  blank: boolean
}

export type Move =
  | { type: 'play'; placements: Placement[] }
  | { type: 'exchange'; tiles: string[] }
  | { type: 'pass' }
  | { type: 'resign' }

export interface MoveRecord {
  player: PlayerIndex
  type: Move['type']
  words?: string[]
  indices?: number[]
  score: number
  tileCount?: number
}

export interface WordGameState {
  board: (BoardTile | null)[]
  bag: string[]
  racks: [string[], string[]]
  scores: [number, number]
  turn: PlayerIndex
  history: MoveRecord[]
  scorelessTurns: number
  status: 'active' | 'finished'
  winner: PlayerIndex | null // null while active, or a tie
  endReason?: 'played-out' | 'scoreless' | 'resigned'
}

export type Rng = () => number

export const MAX_SCORELESS_TURNS = 6

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function draw(bag: string[], rack: string[]): void {
  while (rack.length < RACK_SIZE && bag.length > 0) rack.push(bag.pop()!)
}

export function newGame(rng: Rng = Math.random): WordGameState {
  const bag = shuffle(fullBag(), rng)
  const racks: [string[], string[]] = [[], []]
  draw(bag, racks[0])
  draw(bag, racks[1])
  return {
    board: new Array(BOARD_SIZE * BOARD_SIZE).fill(null),
    bag,
    racks,
    scores: [0, 0],
    turn: 0,
    history: [],
    scorelessTurns: 0,
    status: 'active',
    winner: null,
  }
}

// ---------- play validation & scoring ----------

export interface ScoredWord {
  word: string
  score: number
  indices: number[]
  multiplier: number // word multiplier from newly covered 2W/3W squares (1 if none)
}

export type PlayEvaluation =
  | { ok: true; words: ScoredWord[]; score: number; bonus: boolean }
  | { ok: false; error: string; invalidWords?: string[] }

const rowOf = (i: number) => Math.floor(i / BOARD_SIZE)
const colOf = (i: number) => i % BOARD_SIZE

/** Tiles of the rack that a set of placements would use, or null if the rack can't cover them. */
function remainingRack(rack: string[], placements: Placement[]): string[] | null {
  const left = [...rack]
  for (const p of placements) {
    const needed = p.blank ? BLANK : p.letter
    const at = left.indexOf(needed)
    if (at === -1) return null
    left.splice(at, 1)
  }
  return left
}

/**
 * Validates and scores a play without changing the state. `checkWord` is injectable so the
 * UI can preview a score instantly and tests can use a tiny dictionary.
 */
export function evaluatePlay(
  state: WordGameState,
  player: PlayerIndex,
  placements: Placement[],
  checkWord: (w: string) => boolean,
): PlayEvaluation {
  if (placements.length === 0) return { ok: false, error: 'Place at least one tile.' }

  const seen = new Set<number>()
  for (const p of placements) {
    if (!Number.isInteger(p.index) || p.index < 0 || p.index >= BOARD_SIZE * BOARD_SIZE) {
      return { ok: false, error: 'That square is off the board.' }
    }
    if (seen.has(p.index)) return { ok: false, error: 'Two tiles on one square.' }
    if (state.board[p.index]) return { ok: false, error: 'That square is already taken.' }
    if (!/^[A-Z]$/.test(p.letter)) return { ok: false, error: 'Invalid letter.' }
    seen.add(p.index)
  }
  if (!remainingRack(state.racks[player], placements)) {
    return { ok: false, error: "Those tiles aren't on your rack." }
  }

  const rows = new Set(placements.map((p) => rowOf(p.index)))
  const cols = new Set(placements.map((p) => colOf(p.index)))
  const horizontal = rows.size === 1
  const vertical = cols.size === 1
  if (!horizontal && !vertical) return { ok: false, error: 'Tiles must be in one row or column.' }

  const pending = new Map<number, Placement>(placements.map((p) => [p.index, p]))
  const tileAt = (i: number): BoardTile | null => state.board[i] ?? pending.get(i) ?? null

  // Every square between the first and last new tile must be filled.
  const sorted = [...pending.keys()].sort((a, b) => a - b)
  const step = horizontal ? 1 : BOARD_SIZE
  for (let i = sorted[0]; i <= sorted[sorted.length - 1]; i += step) {
    if (!tileAt(i)) return { ok: false, error: 'Tiles must be connected with no gaps.' }
  }

  const boardEmpty = state.board.every((t) => t === null)
  if (boardEmpty) {
    if (!pending.has(CENTER)) return { ok: false, error: 'The first word must cover the center star.' }
    if (placements.length < 2) return { ok: false, error: 'The first word needs at least two letters.' }
  } else {
    const touches = placements.some((p) =>
      neighbors(p.index).some((n) => state.board[n] !== null),
    )
    if (!touches) return { ok: false, error: 'New words must connect to tiles on the board.' }
  }

  // Collect the word along a direction through square `start`.
  const wordThrough = (start: number, dir: 'h' | 'v'): number[] => {
    const d = dir === 'h' ? 1 : BOARD_SIZE
    const sameLine = (a: number, b: number) => (dir === 'h' ? rowOf(a) === rowOf(b) : true)
    let first = start
    while (first - d >= 0 && sameLine(first - d, start) && tileAt(first - d)) first -= d
    const indices: number[] = []
    for (let i = first; i < BOARD_SIZE * BOARD_SIZE && sameLine(i, start) && tileAt(i); i += d) {
      indices.push(i)
    }
    return indices
  }

  const mainDir: 'h' | 'v' =
    placements.length > 1 ? (horizontal ? 'h' : 'v') : wordThrough(sorted[0], 'h').length > 1 ? 'h' : 'v'
  const crossDir = mainDir === 'h' ? 'v' : 'h'

  const wordIndexLists: number[][] = []
  const main = wordThrough(sorted[0], mainDir)
  if (main.length > 1) wordIndexLists.push(main)
  for (const p of placements) {
    const cross = wordThrough(p.index, crossDir)
    if (cross.length > 1) wordIndexLists.push(cross)
  }
  if (wordIndexLists.length === 0) return { ok: false, error: 'Words must be at least two letters.' }

  const words: ScoredWord[] = wordIndexLists.map((indices) => {
    let sum = 0
    let multiplier = 1
    for (const i of indices) {
      const t = tileAt(i)!
      let pts = t.blank ? 0 : letterPoints(t.letter)
      if (pending.has(i)) {
        const bonus = BONUS_SQUARES[i]
        if (bonus === 'DL') pts *= 2
        else if (bonus === 'TL') pts *= 3
        else if (bonus === 'DW' || bonus === 'START') multiplier *= 2
        else if (bonus === 'TW') multiplier *= 3
      }
      sum += pts
    }
    return { word: indices.map((i) => tileAt(i)!.letter).join(''), score: sum * multiplier, indices, multiplier }
  })

  const invalidWords = words.map((w) => w.word).filter((w) => !checkWord(w))
  if (invalidWords.length > 0) {
    const list = invalidWords.join(', ')
    return {
      ok: false,
      error: invalidWords.length === 1 ? `${list} isn't in the dictionary.` : `Not in the dictionary: ${list}`,
      invalidWords,
    }
  }

  const bonus = placements.length === RACK_SIZE
  const score = words.reduce((s, w) => s + w.score, 0) + (bonus ? FULL_RACK_BONUS : 0)
  return { ok: true, words, score, bonus }
}

function neighbors(i: number): number[] {
  const r = rowOf(i)
  const c = colOf(i)
  const out: number[] = []
  if (r > 0) out.push(i - BOARD_SIZE)
  if (r < BOARD_SIZE - 1) out.push(i + BOARD_SIZE)
  if (c > 0) out.push(i - 1)
  if (c < BOARD_SIZE - 1) out.push(i + 1)
  return out
}

// ---------- applying moves ----------

export type MoveResult = { ok: true; state: WordGameState } | { ok: false; error: string }

const rackValue = (rack: string[]) => rack.reduce((s, l) => s + (l === BLANK ? 0 : letterPoints(l)), 0)
const other = (p: PlayerIndex): PlayerIndex => (p === 0 ? 1 : 0)

export function applyMove(
  state: WordGameState,
  player: PlayerIndex,
  move: Move,
  checkWord: (w: string) => boolean,
  rng: Rng = Math.random,
): MoveResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  if (move.type !== 'resign' && state.turn !== player) return { ok: false, error: "It's not your turn." }

  const next: WordGameState = structuredClone(state)

  if (move.type === 'resign') {
    next.history.push({ player, type: 'resign', score: 0 })
    next.status = 'finished'
    next.winner = other(player)
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }

  if (move.type === 'play') {
    const evaluation = evaluatePlay(state, player, move.placements, checkWord)
    if (!evaluation.ok) return evaluation
    for (const p of move.placements) next.board[p.index] = { letter: p.letter, blank: p.blank }
    next.racks[player] = remainingRack(state.racks[player], move.placements)!
    draw(next.bag, next.racks[player])
    next.scores[player] += evaluation.score
    next.scorelessTurns = 0
    next.history.push({
      player,
      type: 'play',
      words: evaluation.words.map((w) => w.word),
      indices: move.placements.map((p) => p.index),
      score: evaluation.score,
    })
    if (next.racks[player].length === 0 && next.bag.length === 0) {
      const leftover = rackValue(next.racks[other(player)])
      next.scores[player] += leftover
      next.scores[other(player)] -= leftover
      return { ok: true, state: finish(next, 'played-out') }
    }
  } else if (move.type === 'exchange') {
    if (move.tiles.length === 0) return { ok: false, error: 'Pick tiles to swap.' }
    if (state.bag.length < RACK_SIZE) return { ok: false, error: 'Not enough tiles left in the bag to swap.' }
    const left = [...state.racks[player]]
    for (const t of move.tiles) {
      const at = left.indexOf(t)
      if (at === -1) return { ok: false, error: "Those tiles aren't on your rack." }
      left.splice(at, 1)
    }
    draw(next.bag, left)
    next.bag = shuffle([...next.bag, ...move.tiles], rng)
    next.racks[player] = left
    next.scorelessTurns += 1
    next.history.push({ player, type: 'exchange', score: 0, tileCount: move.tiles.length })
  } else {
    next.scorelessTurns += 1
    next.history.push({ player, type: 'pass', score: 0 })
  }

  if (next.scorelessTurns >= MAX_SCORELESS_TURNS) {
    next.scores[0] -= rackValue(next.racks[0])
    next.scores[1] -= rackValue(next.racks[1])
    return { ok: true, state: finish(next, 'scoreless') }
  }

  next.turn = other(player)
  return { ok: true, state: next }
}

function finish(state: WordGameState, reason: WordGameState['endReason']): WordGameState {
  state.status = 'finished'
  state.endReason = reason
  const [a, b] = state.scores
  state.winner = a === b ? null : a > b ? 0 : 1
  return state
}
