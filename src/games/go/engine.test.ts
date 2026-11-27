import { describe, expect, it } from 'vitest'
import { KOMI, applyGoMove, newGoGame, scorePosition, type GoMove, type GoState } from './engine'

const at = (r: number, c: number, size = 9) => r * size + c

function run(moves: GoMove[], start: GoState = newGoGame(9)): GoState {
  let s = start
  for (const m of moves) {
    const r = applyGoMove(s, s.turn, m)
    if (!r.ok) throw new Error(`${JSON.stringify(m)}: ${r.error}`)
    s = r.state
  }
  return s
}
const place = (r: number, c: number): GoMove => ({ type: 'place', point: at(r, c) })
const pass: GoMove = { type: 'pass' }

describe('go basics', () => {
  it('black moves first and stones alternate', () => {
    const s = run([place(2, 2), place(6, 6)])
    expect(s.board[at(2, 2)]).toBe(0)
    expect(s.board[at(6, 6)]).toBe(1)
  })
  it('captures a stone with no liberties', () => {
    // White stone at (1,1) surrounded by black.
    const s = run([place(0, 1), place(1, 1), place(1, 0), pass, place(1, 2), pass, place(2, 1)])
    expect(s.board[at(1, 1)]).toBe(null)
    expect(s.captures[0]).toBe(1)
  })
  it('forbids suicide', () => {
    // Black surrounds (0,0); white may not play there.
    const s = run([place(0, 1), pass, place(1, 0)])
    const r = applyGoMove(s, s.turn, { type: 'place', point: at(0, 0) })
    expect(r.ok).toBe(false)
  })
  it('allows a move that captures even if it looks like suicide', () => {
    // B(1,0), W(0,0), then B(0,1): black's stone has no liberties of its own, but it captures
    // the white corner stone, so the move is legal.
    const s = run([place(1, 0), place(0, 0), place(0, 1)])
    expect(s.board[at(0, 0)]).toBe(null)
    expect(s.captures[0]).toBe(1)
  })
  it('enforces ko', () => {
    // Classic ko shape around (1,1)/(1,2).
    const s = run([
      place(0, 1), place(0, 2),
      place(1, 0), place(1, 3),
      place(2, 1), place(2, 2),
      place(8, 8), place(1, 1), // white plays into (1,1), inside black's mouth
    ])
    // Black captures the white stone at (1,1) by playing (1,2).
    const r1 = applyGoMove(s, s.turn, { type: 'place', point: at(1, 2) })
    expect(r1.ok).toBe(true)
    if (!r1.ok) return
    expect(r1.state.board[at(1, 1)]).toBe(null)
    // White may not immediately retake at (1,1).
    const r2 = applyGoMove(r1.state, r1.state.turn, { type: 'place', point: at(1, 1) })
    expect(r2).toMatchObject({ ok: false })
  })
})

describe('end of game', () => {
  it('two passes start scoring; propose and accept ends the game', () => {
    let s = run([place(4, 4), pass, pass])
    expect(s.phase).toBe('scoring')
    s = run([{ type: 'propose', dead: [] }], s)
    const r = applyGoMove(s, s.turn, { type: 'accept' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    // One black stone owns the whole empty board: 81 points vs komi.
    expect(r.state.final).toEqual({ black: 81, white: KOMI })
    expect(r.state.winner).toBe(r.state.black)
  })
  it("can't accept your own proposal; resume returns to play", () => {
    let s = run([place(4, 4), pass, pass, { type: 'propose', dead: [] }])
    const proposer = s.proposal!.by
    expect(applyGoMove(s, proposer, { type: 'accept' }).ok).toBe(false)
    s = run([{ type: 'resume' }], s)
    expect(s.phase).toBe('play')
  })
  it('scores territory and dead stones', () => {
    // Black wall on column 3, white wall on column 5; a dead white stone inside black's area.
    const s = newGoGame(9)
    for (let r = 0; r < 9; r++) {
      s.board[at(r, 3)] = 0
      s.board[at(r, 5)] = 1
    }
    s.board[at(4, 1)] = 1 // dead white stone in black's territory
    const score = scorePosition(s, [at(4, 1)])
    // Black: 9 wall + 27 territory (cols 0-2). White: 9 wall + 27 territory (cols 6-8) + komi.
    // Column 4 touches both colors, so it's neutral.
    expect(score.black).toBe(36)
    expect(score.white).toBe(36 + KOMI)
  })
})
