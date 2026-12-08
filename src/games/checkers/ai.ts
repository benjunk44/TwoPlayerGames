// Computer opponent for Checkers: alpha-beta search over legal moves with a positional
// evaluation. Levels differ in search depth, thinking time, and how often they blunder.
import { SIZE, legalMoves, type Piece, type PlayerIndex } from './engine'

export type AiLevel = 1 | 2 | 3 | 4 | 5

export const AI_LEVELS: Record<AiLevel, { name: string; description: string; depth: number; blunder: number; timeMs: number }> = {
  1: { name: 'Beginner', description: 'Makes plenty of mistakes — good for learning.', depth: 1, blunder: 0.45, timeMs: 50 },
  2: { name: 'Casual', description: 'Looks one turn ahead and sometimes slips up.', depth: 2, blunder: 0.2, timeMs: 100 },
  3: { name: 'Skilled', description: 'Plans a few moves ahead and rarely blunders.', depth: 4, blunder: 0.05, timeMs: 300 },
  4: { name: 'Advanced', description: 'Plans deeply. A real challenge.', depth: 6, blunder: 0, timeMs: 600 },
  5: { name: 'Expert', description: 'Thinks as far ahead as it can in about a second.', depth: 12, blunder: 0, timeMs: 1000 },
}

type Board = (Piece | null)[]
const row = (i: number) => Math.floor(i / SIZE)
const col = (i: number) => i % SIZE
const kingRow = (p: PlayerIndex) => (p === 0 ? 0 : SIZE - 1)

/** Board after playing `path` (captures removed, promotion applied). */
export function applyPath(board: Board, path: number[]): Board {
  const next = [...board]
  const piece = next[path[0]]!
  next[path[0]] = null
  for (let k = 1; k < path.length; k++) {
    if (Math.abs(row(path[k]) - row(path[k - 1])) === 2) next[(path[k] + path[k - 1]) / 2] = null
  }
  const to = path[path.length - 1]
  next[to] = { p: piece.p, king: piece.king || row(to) === kingRow(piece.p) }
  return next
}

/** Score from `me`'s point of view. */
export function evaluate(board: Board, me: PlayerIndex): number {
  let score = 0
  let mine = 0
  let theirs = 0
  for (let i = 0; i < board.length; i++) {
    const piece = board[i]
    if (!piece) continue
    const sign = piece.p === me ? 1 : -1
    if (piece.p === me) mine++
    else theirs++
    let v = piece.king ? 160 : 100
    if (!piece.king) {
      // Advancement toward crowning.
      const progress = piece.p === 0 ? SIZE - 1 - row(i) : row(i)
      v += progress * 3
      // Keeping the back row guarded slows the opponent's kings.
      if (row(i) === (piece.p === 0 ? SIZE - 1 : 0)) v += 6
    } else {
      // Kings like the center.
      v += 6 - (Math.abs(3.5 - row(i)) + Math.abs(3.5 - col(i)))
    }
    // Pieces on the side edges can't be jumped.
    if (col(i) === 0 || col(i) === SIZE - 1) v += 3
    score += sign * v
  }
  // When ahead, trading down is good.
  if (mine > theirs) score += (24 - mine - theirs) * 2
  else if (theirs > mine) score -= (24 - mine - theirs) * 2
  return score
}

const WIN = 100000

function search(
  board: Board,
  toMove: PlayerIndex,
  me: PlayerIndex,
  depth: number,
  alpha: number,
  beta: number,
  deadline: number,
  ply: number,
): number {
  const moves = legalMoves(board, toMove)
  if (moves.length === 0) return toMove === me ? -WIN + ply : WIN - ply
  if (depth <= 0 || Date.now() > deadline) return evaluate(board, me)
  // Captures first (they're forced anyway when present), longer jumps before shorter.
  moves.sort((a, b) => b.length - a.length)
  const other: PlayerIndex = toMove === 0 ? 1 : 0
  if (toMove === me) {
    let best = -Infinity
    for (const m of moves) {
      best = Math.max(best, search(applyPath(board, m), other, me, depth - 1, alpha, beta, deadline, ply + 1))
      alpha = Math.max(alpha, best)
      if (alpha >= beta) break
    }
    return best
  }
  let best = Infinity
  for (const m of moves) {
    best = Math.min(best, search(applyPath(board, m), other, me, depth - 1, alpha, beta, deadline, ply + 1))
    beta = Math.min(beta, best)
    if (alpha >= beta) break
  }
  return best
}

/** Each legal move with its score at the given depth. */
function scoreMoves(board: Board, me: PlayerIndex, depth: number, deadline: number): { path: number[]; score: number }[] {
  const other: PlayerIndex = me === 0 ? 1 : 0
  return legalMoves(board, me).map((path) => ({
    path,
    score: search(applyPath(board, path), other, me, depth - 1, -Infinity, Infinity, deadline, 1),
  }))
}

/**
 * Picks the computer's move. Searches deeper and deeper until the level's depth or thinking time
 * runs out (iterative deepening), then -- on lower levels -- sometimes picks a worse move on purpose.
 */
export function chooseCheckersMove(
  board: Board,
  me: PlayerIndex,
  level: AiLevel,
  rng: () => number = Math.random,
  timeMs?: number,
): number[] | null {
  const cfg = AI_LEVELS[level]
  const moves = legalMoves(board, me)
  if (moves.length === 0) return null
  if (moves.length === 1) return moves[0]

  const deadline = Date.now() + (timeMs ?? cfg.timeMs)
  let scored = scoreMoves(board, me, 1, Infinity)
  for (let depth = 2; depth <= cfg.depth && Date.now() < deadline; depth++) {
    const attempt = scoreMoves(board, me, depth, deadline)
    if (Date.now() > deadline && depth > 2) break // unfinished deeper search: keep the last complete one
    scored = attempt
  }
  scored.sort((a, b) => b.score - a.score)

  if (rng() < cfg.blunder) {
    // A plausible mistake: any move except the best (weighted toward the middle of the pack).
    const rest = scored.slice(1)
    return rest[Math.floor(rng() * rest.length)].path
  }
  // Break ties between equally good moves at random, so games vary.
  const top = scored.filter((m) => m.score === scored[0].score)
  return top[Math.floor(rng() * top.length)].path
}
