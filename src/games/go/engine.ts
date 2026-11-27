// Go (area scoring, simple ko, no suicide).
//
// Flow: players alternate placing stones or passing. After two passes in a row the game moves
// to scoring: the player to move marks the dead stones and proposes a score; the other player
// accepts (game over) or resumes play.

export type PlayerIndex = 0 | 1
export type Color = 0 | 1 // 0 = black, 1 = white
export const BLACK: Color = 0
export const WHITE: Color = 1
export const KOMI = 6.5
export const SIZES = [9, 13, 19] as const

export type GoMove =
  | { type: 'place'; point: number }
  | { type: 'pass' }
  | { type: 'propose'; dead: number[] }
  | { type: 'accept' }
  | { type: 'resume' }
  | { type: 'resign' }

export interface GoRecord {
  player: PlayerIndex
  type: GoMove['type']
  point?: number
  captured?: number
}

export interface GoState {
  size: number
  board: (Color | null)[]
  black: PlayerIndex // which player has the black stones (black moves first)
  turn: PlayerIndex
  phase: 'play' | 'scoring'
  captures: [number, number] // stones captured BY black, BY white
  previousBoard: string | null // position before the last move, for the ko rule
  passes: number
  proposal?: { by: PlayerIndex; dead: number[] }
  history: GoRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'score' | 'resigned'
  final?: { black: number; white: number }
}

export function newGoGame(size = 9): GoState {
  return {
    size,
    board: new Array(size * size).fill(null),
    black: 0,
    turn: 0,
    phase: 'play',
    captures: [0, 0],
    previousBoard: null,
    passes: 0,
    history: [],
    status: 'active',
    winner: null,
  }
}

export const colorOf = (state: GoState, p: PlayerIndex): Color => (p === state.black ? BLACK : WHITE)
export const playerOf = (state: GoState, c: Color): PlayerIndex => (c === BLACK ? state.black : state.black === 0 ? 1 : 0)

const key = (board: (Color | null)[]) => board.map((c) => (c === null ? '.' : c)).join('')

export function neighbors(size: number, i: number): number[] {
  const r = Math.floor(i / size)
  const c = i % size
  const out: number[] = []
  if (r > 0) out.push(i - size)
  if (r < size - 1) out.push(i + size)
  if (c > 0) out.push(i - 1)
  if (c < size - 1) out.push(i + 1)
  return out
}

/** The connected group of same-colored stones containing `start`, and its liberties. */
export function groupAt(board: (Color | null)[], size: number, start: number): { stones: number[]; liberties: Set<number> } {
  const color = board[start]
  const stones: number[] = []
  const liberties = new Set<number>()
  const seen = new Set([start])
  const stack = [start]
  while (stack.length) {
    const i = stack.pop()!
    stones.push(i)
    for (const n of neighbors(size, i)) {
      if (board[n] === null) liberties.add(n)
      else if (board[n] === color && !seen.has(n)) {
        seen.add(n)
        stack.push(n)
      }
    }
  }
  return { stones, liberties }
}

/** Result of `color` playing at `point`, or an error. Does not check whose turn it is. */
export function tryPlace(
  state: GoState,
  point: number,
  color: Color,
): { ok: true; board: (Color | null)[]; captured: number } | { ok: false; error: string } {
  const { size } = state
  if (!Number.isInteger(point) || point < 0 || point >= size * size) return { ok: false, error: 'Off the board.' }
  if (state.board[point] !== null) return { ok: false, error: 'That point is taken.' }
  const board = [...state.board]
  board[point] = color
  let captured = 0
  for (const n of neighbors(size, point)) {
    if (board[n] !== null && board[n] !== color) {
      const g = groupAt(board, size, n)
      if (g.liberties.size === 0) {
        for (const s of g.stones) board[s] = null
        captured += g.stones.length
      }
    }
  }
  if (groupAt(board, size, point).liberties.size === 0) {
    return { ok: false, error: "You can't play where your stones would have no liberties." }
  }
  if (state.previousBoard !== null && key(board) === state.previousBoard) {
    return { ok: false, error: 'Ko: you can’t retake right away — play elsewhere first.' }
  }
  return { ok: true, board, captured }
}

export interface Score {
  black: number
  white: number
  territory: (Color | null)[] // owner of each empty (or dead-stone) point
}

/** Area scoring: your stones on the board plus empty points surrounded only by your stones. */
export function scorePosition(state: GoState, dead: number[]): Score {
  const { size } = state
  const board = [...state.board]
  for (const d of dead) board[d] = null
  const territory: (Color | null)[] = new Array(size * size).fill(null)
  const seen = new Set<number>()
  let black = 0
  let white = KOMI
  for (let i = 0; i < board.length; i++) {
    if (board[i] === BLACK) black++
    else if (board[i] === WHITE) white++
  }
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== null || seen.has(i)) continue
    const region: number[] = []
    const borders = new Set<Color>()
    const stack = [i]
    seen.add(i)
    while (stack.length) {
      const p = stack.pop()!
      region.push(p)
      for (const n of neighbors(size, p)) {
        if (board[n] === null) {
          if (!seen.has(n)) {
            seen.add(n)
            stack.push(n)
          }
        } else borders.add(board[n]!)
      }
    }
    if (borders.size === 1) {
      const owner = [...borders][0]
      for (const p of region) territory[p] = owner
      if (owner === BLACK) black += region.length
      else white += region.length
    }
  }
  return { black, white, territory }
}

export type GoResult = { ok: true; state: GoState } | { ok: false; error: string }

export function applyGoMove(state: GoState, player: PlayerIndex, move: GoMove): GoResult {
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

  switch (move.type) {
    case 'place': {
      if (state.phase !== 'play') return { ok: false, error: 'The game is being scored.' }
      const color = colorOf(state, player)
      const r = tryPlace(state, move.point, color)
      if (!r.ok) return r
      next.previousBoard = key(state.board)
      next.board = r.board
      next.captures[color] += r.captured
      next.passes = 0
      next.history.push({ player, type: 'place', point: move.point, captured: r.captured })
      next.turn = other
      return { ok: true, state: next }
    }
    case 'pass': {
      if (state.phase !== 'play') return { ok: false, error: 'The game is being scored.' }
      next.previousBoard = key(state.board)
      next.passes += 1
      next.history.push({ player, type: 'pass' })
      next.turn = other
      if (next.passes >= 2) next.phase = 'scoring'
      return { ok: true, state: next }
    }
    case 'propose': {
      if (state.phase !== 'scoring') return { ok: false, error: 'Scoring starts after both players pass.' }
      const dead = [...new Set(move.dead)]
      if (dead.some((d) => state.board[d] === null || state.board[d] === undefined)) return { ok: false, error: 'Only stones can be marked dead.' }
      next.proposal = { by: player, dead }
      next.history.push({ player, type: 'propose' })
      next.turn = other
      return { ok: true, state: next }
    }
    case 'accept': {
      if (state.phase !== 'scoring' || !state.proposal || state.proposal.by === player) {
        return { ok: false, error: 'There’s no score to accept yet.' }
      }
      const score = scorePosition(state, state.proposal.dead)
      next.history.push({ player, type: 'accept' })
      next.status = 'finished'
      next.endReason = 'score'
      next.final = { black: score.black, white: score.white }
      next.winner = playerOf(state, score.black > score.white ? BLACK : WHITE)
      return { ok: true, state: next }
    }
    case 'resume': {
      if (state.phase !== 'scoring') return { ok: false, error: 'The game isn’t being scored.' }
      next.phase = 'play'
      next.passes = 0
      delete next.proposal
      next.history.push({ player, type: 'resume' })
      // The player who resumes moves next.
      return { ok: true, state: next }
    }
  }
}
