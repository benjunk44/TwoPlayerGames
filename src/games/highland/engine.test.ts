import { describe, expect, it } from 'vitest'
import { applyHighlandMove, canPlayOnRoute, fullDeck, newHighlandGame, routeScore, type HighlandMove, type HighlandState } from './engine'

function run(s: HighlandState, moves: [0 | 1, HighlandMove][]): HighlandState {
  for (const [p, m] of moves) {
    const r = applyHighlandMove(s, p, m, () => 0.3)
    if (!r.ok) throw new Error(`${JSON.stringify(m)}: ${r.error}`)
    s = r.state
  }
  return s
}

describe('cards and setup', () => {
  it('has 60 cards: 5 routes x (9 numbers + 3 backers)', () => {
    expect(fullDeck()).toHaveLength(60)
    expect(fullDeck().filter((c) => c.includes('-b'))).toHaveLength(15)
  })
  it('deals 8 each', () => {
    const s = newHighlandGame()
    expect(s.hands[0]).toHaveLength(8)
    expect(s.deck).toHaveLength(44)
  })
})

describe('route rules', () => {
  it('numbers must rise; backers only before numbers', () => {
    expect(canPlayOnRoute([], '0-b0')).toBe(true)
    expect(canPlayOnRoute(['0-b0'], '0-b1')).toBe(true)
    expect(canPlayOnRoute(['0-b0', '0-4'], '0-b1')).toBe(false)
    expect(canPlayOnRoute(['0-4'], '0-7')).toBe(true)
    expect(canPlayOnRoute(['0-4'], '0-3')).toBe(false)
    expect(canPlayOnRoute(['0-4'], '0-4')).toBe(false)
  })
  it('scores routes', () => {
    expect(routeScore([])).toBe(0)
    expect(routeScore(['0-3', '0-5', '0-7', '0-9'])).toBe(4)
    expect(routeScore(['0-b0', '0-3', '0-5', '0-7', '0-9'])).toBe(8)
    expect(routeScore(['0-b0', '0-b1', '0-4'])).toBe(-48) // (4 - 20) x 3
    // 8 cards: 2..9 = 44 -> 24, +20 bonus
    expect(routeScore(['0-2', '0-3', '0-4', '0-5', '0-6', '0-7', '0-8', '0-9'])).toBe(44)
  })
})

describe('turns', () => {
  function custom(): HighlandState {
    const s = newHighlandGame(3, () => 0.3)
    s.hands = [['0-5', '1-7', '2-b0', '3-2', '4-9', '0-3', '1-2', '2-4'], ['0-6', '1-8', '2-5', '3-3', '4-10', '0-9', '1-3', '2-6']]
    s.deck = ['4-2', '4-3', '4-4']
    s.turn = 0
    s.phase = 'play'
    return s
  }
  it('play then draw passes the turn', () => {
    const s = run(custom(), [
      [0, { type: 'play', card: '0-5', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
    ])
    expect(s.routes[0][0]).toEqual(['0-5'])
    expect(s.turn).toBe(1)
    expect(s.hands[0]).toHaveLength(8)
    expect(s.lastDrawn).toEqual(['4-4', null])
  })
  it("can't play a lower card on a route", () => {
    const s = run(custom(), [
      [0, { type: 'play', card: '0-5', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
      [1, { type: 'play', card: '0-6', to: 'discard' }],
      [1, { type: 'draw', from: 'deck' }],
    ])
    expect(applyHighlandMove(s, 0, { type: 'play', card: '0-3', to: 'route' }).ok).toBe(false)
  })
  it("can't draw back the card you just discarded, but can draw from other piles", () => {
    let s = run(custom(), [[0, { type: 'play', card: '3-2', to: 'discard' }]])
    expect(applyHighlandMove(s, 0, { type: 'draw', from: 'discard', route: 3 }).ok).toBe(false)
    s = run(s, [[0, { type: 'draw', from: 'deck' }], [1, { type: 'play', card: '3-3', to: 'route' }]])
    const r = applyHighlandMove(s, 1, { type: 'draw', from: 'discard', route: 3 })
    expect(r.ok).toBe(true)
  })
  it('drawing the last card ends the round and starts the next', () => {
    const s = run(custom(), [
      [0, { type: 'play', card: '4-9', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
      [1, { type: 'play', card: '4-10', to: 'route' }],
      [1, { type: 'draw', from: 'deck' }],
      [0, { type: 'play', card: '1-7', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }], // last card
    ])
    expect(s.results).toHaveLength(1)
    // Player 0: route 4 has 9 -> -11; route 1 has 7 -> -13. Player 1: route 4 has 10 -> -10.
    expect(s.results[0].score).toEqual([-24, -10])
    expect(s.round).toBe(2)
    expect(s.turn).toBe(1) // starter alternates
    expect(s.hands[0]).toHaveLength(8)
  })
  it('a 1-round game ends after the first round', () => {
    const s = newHighlandGame(1, () => 0.3)
    s.deck = ['4-2']
    s.turn = 0
    const done = run(s, [
      [0, { type: 'play', card: s.hands[0][0], to: 'discard' }],
      [0, { type: 'draw', from: 'deck' }],
    ])
    expect(done.status).toBe('finished')
    expect(done.winner).toBe(null) // nobody started a route: 0-0
  })
})

describe("Callie's Custom Ruleset", () => {
  function callie(): HighlandState {
    const s = newHighlandGame(3, () => 0.3, 'callie')
    s.hands = [
      ['0-5', '1-7', '2-b0', '3-2', '4-9', '0-3', '1-2', '2-4', '0-b1', '1-9'],
      ['0-6', '1-8', '2-5', '3-3', '4-10', '0-9', '1-3', '2-6', '3-9', '4-2'],
    ]
    s.deck = ['4-3', '4-4']
    s.turn = 0
    s.phase = 'play'
    return s
  }
  it('deals 10 cards each', () => {
    const s = newHighlandGame(3, Math.random, 'callie')
    expect(s.hands[0]).toHaveLength(10)
    expect(s.deck).toHaveLength(40)
  })
  it('a mulligan ignores the order rules, once per round', () => {
    let s = run(callie(), [
      [0, { type: 'play', card: '0-5', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
      [1, { type: 'play', card: '3-3', to: 'discard' }],
      [1, { type: 'draw', from: 'deck' }], // deck now empty -> final plays, player 0 first
    ])
    expect(s.phase).toBe('final')
    expect(s.turn).toBe(0)
    // Without a mulligan, a Backer after a number is refused; with it, it's allowed.
    expect(applyHighlandMove(s, 0, { type: 'play', card: '0-b1', to: 'route' }).ok).toBe(false)
    s = run(s, [[0, { type: 'play', card: '0-b1', to: 'route', mulligan: true }]])
    expect(s.routes[0][0]).toEqual(['0-5', '0-b1'])
    expect(s.mulligansUsed).toEqual([true, false])
  })
  it('a second mulligan in the same round is refused', () => {
    const s = run(callie(), [
      [0, { type: 'play', card: '0-5', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
      [1, { type: 'play', card: '0-6', to: 'route' }],
      [1, { type: 'draw', from: 'deck' }],
      [0, { type: 'play', card: '0-3', to: 'route', mulligan: true }],
      [1, { type: 'play', card: '0-9', to: 'route' }],
    ])
    expect(applyHighlandMove(s, 0, { type: 'play', card: '0-b1', to: 'route', mulligan: true })).toMatchObject({ ok: false })
  })
  it('after the deck runs out each player makes 2 more plays, then the round is scored', () => {
    let s = run(callie(), [
      [0, { type: 'play', card: '4-9', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
      [1, { type: 'play', card: '4-10', to: 'route' }],
      [1, { type: 'draw', from: 'deck' }], // deck empty
    ])
    expect(applyHighlandMove(s, 0, { type: 'draw', from: 'deck' }).ok).toBe(false)
    s = run(s, [
      [0, { type: 'play', card: '1-7', to: 'route' }],
      [1, { type: 'play', card: '1-8', to: 'route' }],
      [0, { type: 'play', card: '1-9', to: 'route' }],
    ])
    expect(s.results).toHaveLength(0)
    s = run(s, [[1, { type: 'play', card: '2-5', to: 'discard' }]])
    expect(s.results).toHaveLength(1)
    // P0: route 4 has 9 (-11), route 1 has 7, 9 (-4) = -15. P1: 10 (-10), 8 (-12) = -22.
    expect(s.results[0].score).toEqual([-15, -22])
    expect(s.round).toBe(2)
    expect(s.hands[0]).toHaveLength(10)
    expect(s.mulligansUsed).toEqual([false, false])
  })
  it('traditional games refuse mulligans', () => {
    const s = newHighlandGame(3, () => 0.3)
    s.turn = 0
    expect(applyHighlandMove(s, 0, { type: 'play', card: s.hands[0][0], to: 'route', mulligan: true }).ok).toBe(false)
  })
})

describe("Callie's Custom undo", () => {
  function callie(): HighlandState {
    const s = newHighlandGame(3, () => 0.3, 'callie')
    s.hands = [
      ['0-5', '1-7', '2-b0', '3-2', '4-9', '0-3', '1-2', '2-4', '0-b1', '1-9'],
      ['0-6', '1-8', '2-5', '3-3', '4-10', '0-9', '1-3', '2-6', '3-9', '4-2'],
    ]
    s.deck = ['4-3', '4-4', '4-5']
    s.turn = 0
    s.phase = 'play'
    return s
  }
  it('undoes a route play before drawing', () => {
    const s = run(callie(), [[0, { type: 'play', card: '0-5', to: 'route' }], [0, { type: 'undo' }]])
    expect(s.routes[0][0]).toEqual([])
    expect(s.hands[0]).toContain('0-5')
    expect(s.phase).toBe('play')
    expect(s.turn).toBe(0)
  })
  it('undoes a discard, and the card can be played differently', () => {
    const s = run(callie(), [
      [0, { type: 'play', card: '3-2', to: 'discard' }],
      [0, { type: 'undo' }],
      [0, { type: 'play', card: '3-2', to: 'route' }],
    ])
    expect(s.discards[3]).toEqual([])
    expect(s.routes[0][3]).toEqual(['3-2'])
  })
  it('undoing a mulligan gives the mulligan back', () => {
    let s = run(callie(), [
      [0, { type: 'play', card: '0-5', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
      [1, { type: 'play', card: '3-3', to: 'discard' }],
      [1, { type: 'draw', from: 'deck' }],
      [0, { type: 'play', card: '0-3', to: 'route', mulligan: true }],
    ])
    expect(s.mulligansUsed).toEqual([true, false])
    s = run(s, [[0, { type: 'undo' }]])
    expect(s.mulligansUsed).toEqual([false, false])
    expect(s.routes[0][0]).toEqual(['0-5'])
  })
  it("can't undo after drawing, or in traditional games", () => {
    const s = run(callie(), [
      [0, { type: 'play', card: '0-5', to: 'route' }],
      [0, { type: 'draw', from: 'deck' }],
    ])
    expect(applyHighlandMove(s, 1, { type: 'undo' }).ok).toBe(false)
    const t = newHighlandGame(3, () => 0.3)
    t.turn = 0
    const r = applyHighlandMove(t, 0, { type: 'play', card: t.hands[0][0], to: 'discard' })
    expect(r.ok && applyHighlandMove(r.state, 0, { type: 'undo' }).ok).toBe(false)
  })
})
