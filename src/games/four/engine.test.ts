import { describe, expect, it } from 'vitest'
import { COLS, ROWS, applyFourMove, newFourGame, type FourState } from './engine'

function play(cols: number[], start: FourState = newFourGame()): FourState {
  let s = start
  for (const col of cols) {
    const r = applyFourMove(s, s.turn, { type: 'drop', col })
    if (!r.ok) throw new Error(r.error)
    s = r.state
  }
  return s
}

describe('four in a row', () => {
  it('discs stack from the bottom', () => {
    const s = play([3, 3])
    expect(s.board[(ROWS - 1) * COLS + 3]).toBe(0)
    expect(s.board[(ROWS - 2) * COLS + 3]).toBe(1)
  })
  it('detects a horizontal win', () => {
    const s = play([0, 0, 1, 1, 2, 2, 3])
    expect(s.winner).toBe(0)
    expect(s.winLine).toHaveLength(4)
  })
  it('detects a vertical win', () => {
    const s = play([0, 1, 0, 1, 0, 1, 0])
    expect(s.winner).toBe(0)
  })
  it('detects a diagonal win', () => {
    // Player 0 builds / diagonal on columns 0-3.
    const s = play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3])
    expect(s.status).toBe('finished')
    expect(s.winner).toBe(0)
  })
  it('detects the other diagonal', () => {
    const s = play([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3])
    expect(s.winner).toBe(0)
  })
  it('rejects a full column and out-of-turn moves', () => {
    const s = play([0, 0, 0, 0, 0, 0])
    expect(applyFourMove(s, s.turn, { type: 'drop', col: 0 })).toMatchObject({ ok: false, error: 'That column is full.' })
    expect(applyFourMove(s, s.turn === 0 ? 1 : 0, { type: 'drop', col: 1 }).ok).toBe(false)
  })
  it('a full board with no line is a draw', () => {
    // Column order that fills the board without four in a row.
    const order = [0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6]
    const s = play(order)
    expect(s.status).toBe('finished')
    expect(s.endReason).toBe('full')
    expect(s.winner).toBe(null)
  })
})
