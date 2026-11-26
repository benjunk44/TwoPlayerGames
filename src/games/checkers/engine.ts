// Pure rules engine for Checkers (American/English draughts on an 8x8 board).
// - Men move diagonally forward one square; kings move diagonally either way.
// - Captures are mandatory, and a multi-jump must be completed.
// - A man reaching the far row becomes a king, which ends the move.
// - You lose when you have no legal move (including having no pieces).
// - 80 moves in a row (40 each) with no capture and no man moving is a draw.

export type PlayerIndex = 0 | 1

export interface Piece {
  p: PlayerIndex
  king: boolean
}

export type CheckersMove = { type: 'move'; path: number[] } | { type: 'resign' }

export interface CheckersRecord {
  player: PlayerIndex
  type: 'move' | 'resign'
  path?: number[]
  captures?: number
  promoted?: boolean
}

export interface CheckersState {
  board: (Piece | null)[] // 64 squares, index = row * 8 + col; row 0 is player 1's home side
  turn: PlayerIndex
  history: CheckersRecord[]
  quietPlies: number
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'no-moves' | 'resigned' | 'draw'
}

export const SIZE = 8
export const DRAW_AFTER_QUIET_PLIES = 80

const row = (i: number) => Math.floor(i / SIZE)
const col = (i: number) => i % SIZE
export const isDark = (i: number) => (row(i) + col(i)) % 2 === 1

/** Player 0 starts on rows 5-7 and moves up (toward row 0); player 1 starts on rows 0-2 and moves down. */
const forward = (p: PlayerIndex) => (p === 0 ? -1 : 1)
const kingRow = (p: PlayerIndex) => (p === 0 ? 0 : SIZE - 1)

export function newCheckersGame(): CheckersState {
  const board: (Piece | null)[] = new Array(SIZE * SIZE).fill(null)
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (!isDark(i)) continue
    if (row(i) <= 2) board[i] = { p: 1, king: false }
    else if (row(i) >= 5) board[i] = { p: 0, king: false }
  }
  return { board, turn: 0, history: [], quietPlies: 0, status: 'active', winner: null }
}

function directions(piece: Piece): [number, number][] {
  const f = forward(piece.p)
  return piece.king ? [[f, -1], [f, 1], [-f, -1], [-f, 1]] : [[f, -1], [f, 1]]
}

function step(i: number, dr: number, dc: number, n = 1): number | null {
  const r = row(i) + dr * n
  const c = col(i) + dc * n
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : null
}

/** Every complete legal move for `player`, as paths of squares [from, ..., to]. */
export function legalMoves(board: (Piece | null)[], player: PlayerIndex): number[][] {
  const jumps: number[][] = []
  const simple: number[][] = []

  for (let from = 0; from < board.length; from++) {
    const piece = board[from]
    if (!piece || piece.p !== player) continue

    const explore = (at: number, path: number[], captured: Set<number>) => {
      let extended = false
      // A man that has just been crowned stops.
      const reachedKingRow = !piece.king && path.length > 1 && row(at) === kingRow(player)
      if (!reachedKingRow) {
        for (const [dr, dc] of directions(piece)) {
          const mid = step(at, dr, dc)
          const land = step(at, dr, dc, 2)
          if (mid === null || land === null) continue
          const victim = board[mid]
          if (!victim || victim.p === player || captured.has(mid)) continue
          if (board[land] !== null && land !== from) continue
          extended = true
          explore(land, [...path, land], new Set([...captured, mid]))
        }
      }
      if (!extended && path.length > 1) jumps.push(path)
    }
    explore(from, [from], new Set())

    for (const [dr, dc] of directions(piece)) {
      const to = step(from, dr, dc)
      if (to !== null && board[to] === null) simple.push([from, to])
    }
  }
  return jumps.length > 0 ? jumps : simple
}

export type CheckersResult = { ok: true; state: CheckersState } | { ok: false; error: string }

export function applyCheckersMove(state: CheckersState, player: PlayerIndex, move: CheckersMove): CheckersResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  const other: PlayerIndex = player === 0 ? 1 : 0

  if (move.type === 'resign') {
    const next = structuredClone(state)
    next.history.push({ player, type: 'resign' })
    next.status = 'finished'
    next.winner = other
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }

  if (state.turn !== player) return { ok: false, error: "It's not your turn." }
  const key = move.path.join(',')
  const legal = legalMoves(state.board, player)
  if (!legal.some((m) => m.join(',') === key)) {
    const mustJump = legal.length > 0 && Math.abs(row(legal[0][1]) - row(legal[0][0])) === 2
    return { ok: false, error: mustJump ? 'You must take a jump.' : "That move isn't allowed." }
  }

  const next = structuredClone(state)
  const from = move.path[0]
  const to = move.path[move.path.length - 1]
  const piece = next.board[from]!
  let captures = 0
  for (let k = 1; k < move.path.length; k++) {
    const a = move.path[k - 1]
    const b = move.path[k]
    if (Math.abs(row(b) - row(a)) === 2) {
      next.board[(a + b) / 2] = null
      captures++
    }
  }
  next.board[from] = null
  const promoted = !piece.king && row(to) === kingRow(player)
  next.board[to] = { p: player, king: piece.king || promoted }

  next.quietPlies = captures > 0 || !piece.king ? 0 : next.quietPlies + 1
  next.history.push({ player, type: 'move', path: move.path, captures, promoted })
  next.turn = other

  if (legalMoves(next.board, other).length === 0) {
    next.status = 'finished'
    next.winner = player
    next.endReason = 'no-moves'
  } else if (next.quietPlies >= DRAW_AFTER_QUIET_PLIES) {
    next.status = 'finished'
    next.winner = null
    next.endReason = 'draw'
  }
  return { ok: true, state: next }
}

export function pieceCounts(board: (Piece | null)[]): [number, number] {
  const counts: [number, number] = [0, 0]
  for (const piece of board) if (piece) counts[piece.p]++
  return counts
}
