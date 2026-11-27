// Four in a Row: drop discs into a 7-wide, 6-tall grid; first to line up four wins.

export type PlayerIndex = 0 | 1
export const COLS = 7
export const ROWS = 6

export type FourMove = { type: 'drop'; col: number } | { type: 'resign' }

export interface FourRecord {
  player: PlayerIndex
  type: 'drop' | 'resign'
  col?: number
  index?: number
}

export interface FourState {
  board: (PlayerIndex | null)[] // row-major, row 0 is the top
  turn: PlayerIndex
  history: FourRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'four' | 'full' | 'resigned'
  winLine?: number[]
}

export function newFourGame(): FourState {
  return { board: new Array(COLS * ROWS).fill(null), turn: 0, history: [], status: 'active', winner: null }
}

/** The square a disc dropped in `col` would land on, or -1 if the column is full. */
export function landingIndex(board: (PlayerIndex | null)[], col: number): number {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (board[row * COLS + col] === null) return row * COLS + col
  }
  return -1
}

function lineThrough(board: (PlayerIndex | null)[], index: number): number[] | null {
  const player = board[index]
  if (player === null) return null
  const r0 = Math.floor(index / COLS)
  const c0 = index % COLS
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [index]
    for (const sign of [1, -1]) {
      let r = r0 + dr * sign
      let c = c0 + dc * sign
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r * COLS + c] === player) {
        line.push(r * COLS + c)
        r += dr * sign
        c += dc * sign
      }
    }
    if (line.length >= 4) return line.sort((a, b) => a - b)
  }
  return null
}

export type FourResult = { ok: true; state: FourState } | { ok: false; error: string }

export function applyFourMove(state: FourState, player: PlayerIndex, move: FourMove): FourResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  const next = structuredClone(state)
  const other: PlayerIndex = player === 0 ? 1 : 0

  if (move.type === 'resign') {
    next.history.push({ player, type: 'resign' })
    next.status = 'finished'
    next.winner = other
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }

  if (state.turn !== player) return { ok: false, error: "It's not your turn." }
  if (!Number.isInteger(move.col) || move.col < 0 || move.col >= COLS) return { ok: false, error: 'Pick a column.' }
  const index = landingIndex(state.board, move.col)
  if (index === -1) return { ok: false, error: 'That column is full.' }

  next.board[index] = player
  next.history.push({ player, type: 'drop', col: move.col, index })
  const line = lineThrough(next.board, index)
  if (line) {
    next.status = 'finished'
    next.winner = player
    next.endReason = 'four'
    next.winLine = line
  } else if (next.board.every((c) => c !== null)) {
    next.status = 'finished'
    next.winner = null
    next.endReason = 'full'
  } else {
    next.turn = other
  }
  return { ok: true, state: next }
}
