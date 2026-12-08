import { describe, expect, it } from 'vitest'
import { applyCheckersMove, legalMoves, newCheckersGame, type CheckersState, type Piece } from './engine'
import { chooseCheckersMove, type AiLevel } from './ai'

const sq = (r: number, c: number) => r * 8 + c

/** Seeded random numbers so test games are repeatable. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

function playGame(levels: [AiLevel, AiLevel], seed: number, maxPlies = 200): CheckersState {
  let s = newCheckersGame()
  s.turn = seed % 2 === 0 ? 0 : 1
  const rng = seeded(seed)
  for (let i = 0; i < maxPlies && s.status === 'active'; i++) {
    const p = s.turn
    // Fixed small thinking budgets keep the test fast; depth still differs by level.
    const path = chooseCheckersMove(s.board, p, levels[p], rng, 40)
    const r = applyCheckersMove(s, p, { type: 'move', path: path! })
    if (!r.ok) throw new Error(r.error)
    s = r.state
  }
  return s
}

describe('checkers computer', () => {
  it('always returns a legal move', () => {
    const s = newCheckersGame()
    for (const level of [1, 2, 3, 4, 5] as AiLevel[]) {
      const path = chooseCheckersMove(s.board, 0, level, seeded(level), 30)
      expect(legalMoves(s.board, 0).some((m) => m.join() === path!.join())).toBe(true)
    }
  })

  it('takes a free piece when it can', () => {
    const board: (Piece | null)[] = new Array(64).fill(null)
    board[sq(5, 2)] = { p: 0, king: false }
    board[sq(4, 3)] = { p: 1, king: false }
    board[sq(0, 7)] = { p: 1, king: false }
    const path = chooseCheckersMove(board, 0, 3, seeded(1), 50)
    expect(path).toEqual([sq(5, 2), sq(3, 4)])
  })

  it("doesn't walk into an obvious capture on Skilled", () => {
    // Moving 5,4 -> 4,5 would let black jump it from 3,6; moving 5,0 -> 4,1 is safe.
    const board: (Piece | null)[] = new Array(64).fill(null)
    board[sq(5, 4)] = { p: 0, king: false }
    board[sq(5, 0)] = { p: 0, king: false }
    board[sq(3, 6)] = { p: 1, king: false }
    board[sq(0, 1)] = { p: 1, king: false }
    for (let seed = 1; seed <= 5; seed++) {
      const path = chooseCheckersMove(board, 0, 3, seeded(seed), 100)!
      expect(path[path.length - 1]).not.toBe(sq(4, 5))
    }
  })

  it('Expert beats Beginner far more often than not', () => {
    let expertWins = 0
    let beginnerWins = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = playGame([5, 1], seed)
      if (s.winner === 0) expertWins++
      if (s.winner === 1) beginnerWins++
    }
    expect(expertWins).toBeGreaterThanOrEqual(5)
    expect(beginnerWins).toBe(0)
  }, 60_000)
})

