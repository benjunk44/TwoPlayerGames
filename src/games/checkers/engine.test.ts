import { describe, expect, it } from 'vitest'
import { applyCheckersMove, legalMoves, newCheckersGame, pieceCounts, type CheckersState, type Piece } from './engine'

const sq = (r: number, c: number) => r * 8 + c

function emptyState(pieces: [number, number, Piece][], turn: 0 | 1 = 0): CheckersState {
  const s = newCheckersGame()
  s.board = new Array(64).fill(null)
  for (const [r, c, p] of pieces) s.board[sq(r, c)] = p
  s.turn = turn
  return s
}
const man = (p: 0 | 1): Piece => ({ p, king: false })
const king = (p: 0 | 1): Piece => ({ p, king: true })

describe('setup', () => {
  it('has 12 pieces each on dark squares', () => {
    const s = newCheckersGame()
    expect(pieceCounts(s.board)).toEqual([12, 12])
  })
  it('player 0 has 7 opening moves', () => {
    expect(legalMoves(newCheckersGame().board, 0)).toHaveLength(7)
  })
})

describe('moves', () => {
  it('men only move forward', () => {
    const s = emptyState([[4, 3, man(0)]])
    const moves = legalMoves(s.board, 0).map((m) => m[1])
    expect(moves.sort()).toEqual([sq(3, 2), sq(3, 4)].sort())
  })
  it('kings move both ways', () => {
    const s = emptyState([[4, 3, king(0)]])
    expect(legalMoves(s.board, 0)).toHaveLength(4)
  })
  it('captures are mandatory', () => {
    const s = emptyState([[5, 2, man(0)], [4, 3, man(1)], [6, 7, man(0)]])
    const moves = legalMoves(s.board, 0)
    expect(moves).toEqual([[sq(5, 2), sq(3, 4)]])
    const r = applyCheckersMove(s, 0, { type: 'move', path: [sq(6, 7), sq(5, 6)] })
    expect(r).toMatchObject({ ok: false, error: 'You must take a jump.' })
  })
  it('multi-jumps must be completed and remove every captured piece', () => {
    const s = emptyState([[6, 1, man(0)], [5, 2, man(1)], [3, 4, man(1)], [0, 7, man(1)]])
    const moves = legalMoves(s.board, 0)
    expect(moves).toEqual([[sq(6, 1), sq(4, 3), sq(2, 5)]])
    expect(applyCheckersMove(s, 0, { type: 'move', path: [sq(6, 1), sq(4, 3)] }).ok).toBe(false)
    const r = applyCheckersMove(s, 0, { type: 'move', path: moves[0] })
    if (!r.ok) throw new Error(r.error)
    expect(pieceCounts(r.state.board)).toEqual([1, 1])
    expect(r.state.history[0].captures).toBe(2)
  })
  it('reaching the far row crowns and ends the move', () => {
    // Jumping into row 0 crowns; even though a king could keep jumping, the move stops.
    const s = emptyState([[2, 1, man(0)], [1, 2, man(1)], [1, 4, man(1)], [7, 0, man(1)]])
    const moves = legalMoves(s.board, 0)
    expect(moves).toEqual([[sq(2, 1), sq(0, 3)]])
    const r = applyCheckersMove(s, 0, { type: 'move', path: moves[0] })
    if (!r.ok) throw new Error(r.error)
    expect(r.state.board[sq(0, 3)]).toEqual(king(0))
    expect(r.state.history[0].promoted).toBe(true)
  })
})

describe('game end', () => {
  it('capturing the last piece wins', () => {
    const s = emptyState([[5, 2, man(0)], [4, 3, man(1)]])
    const r = applyCheckersMove(s, 0, { type: 'move', path: [sq(5, 2), sq(3, 4)] })
    expect(r.ok && r.state.winner).toBe(0)
    expect(r.ok && r.state.endReason).toBe('no-moves')
  })
  it('a blocked opponent loses', () => {
    // Player 1's man on (6,1) can only move down onto (7,0)/(7,2), both occupied.
    // (5,0) and (5,2) are filled too, so player 0 has no forced jump over it.
    const s = emptyState([
      [6, 1, man(1)],
      [7, 0, man(0)],
      [7, 2, man(0)],
      [5, 0, man(0)],
      [5, 2, man(0)],
      [3, 4, man(0)],
    ])
    const r = applyCheckersMove(s, 0, { type: 'move', path: [sq(3, 4), sq(2, 3)] })
    expect(r.ok && r.state.status).toBe('finished')
    expect(r.ok && r.state.winner).toBe(0)
  })
  it('rejects moves out of turn', () => {
    expect(applyCheckersMove(newCheckersGame(), 1, { type: 'move', path: [sq(2, 1), sq(3, 0)] }).ok).toBe(false)
  })
  it('80 quiet king moves is a draw', () => {
    let s = emptyState([[0, 1, king(0)], [7, 6, king(1)]])
    const shuttle: Record<number, [number, number]> = { 0: [sq(0, 1), sq(1, 0)], 1: [sq(7, 6), sq(6, 7)] }
    for (let i = 0; i < 80; i++) {
      const p = s.turn
      const [a, b] = shuttle[p]
      const path = s.board[a] ? [a, b] : [b, a]
      const r = applyCheckersMove(s, p, { type: 'move', path })
      if (!r.ok) throw new Error(r.error)
      s = r.state
    }
    expect(s.status).toBe('finished')
    expect(s.endReason).toBe('draw')
    expect(s.winner).toBe(null)
  })
  it('resigning gives the win to the opponent', () => {
    const r = applyCheckersMove(newCheckersGame(), 0, { type: 'resign' })
    expect(r.ok && r.state.winner).toBe(1)
  })
})
