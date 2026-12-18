import { describe, expect, it } from 'vitest'
import { applyCaljoMove, fullDeck, newCaljoGame, setupPending, visibleSum, type CaljoMove, type CaljoState, type Grid, type PlayerIndex } from './engine'

function play(s: CaljoState, p: PlayerIndex, m: CaljoMove): CaljoState {
  const r = applyCaljoMove(s, p, m, () => 0.5)
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const gridOf = (values: number[], up = false): Grid => values.map((value) => ({ value, up }))

/** A game past setup, with chosen grids, deck, and discard. */
function rigged(g0: number[], g1: number[], opts: { deck?: number[]; discard?: number[]; turn?: PlayerIndex } = {}): CaljoState {
  const s = newCaljoGame(false, () => 0.3)
  s.grids = [gridOf(g0), gridOf(g1)]
  s.deck = opts.deck ?? [5, 5, 5, 5, 5]
  s.discard = opts.discard ?? [7]
  s.phase = 'draw'
  s.turn = opts.turn ?? 0
  return s
}

describe('deal and setup', () => {
  it('has the 150-card deck and deals 12 each plus a discard', () => {
    const deck = fullDeck()
    expect(deck.length).toBe(150)
    expect(deck.filter((v) => v === -2).length).toBe(5)
    expect(deck.filter((v) => v === 0).length).toBe(15)
    expect(deck.filter((v) => v === 12).length).toBe(10)
    const s = newCaljoGame()
    expect(s.grids[0].length).toBe(12)
    expect(s.discard.length).toBe(1)
    expect(s.deck.length).toBe(150 - 25)
  })
  it('both players flip two at the same time; higher sum starts', () => {
    let s = newCaljoGame(false, () => 0.3)
    s.grids = [gridOf([12, -2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), gridOf([4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])]
    expect(setupPending(s)).toEqual([0, 1])
    s = play(s, 1, { type: 'flip', slot: 0 })
    s = play(s, 0, { type: 'flip', slot: 0 })
    expect(applyCaljoMove(s, 0, { type: 'draw', from: 'deck' }).ok).toBe(false)
    s = play(s, 0, { type: 'flip', slot: 1 })
    expect(applyCaljoMove(s, 0, { type: 'flip', slot: 2 }).ok).toBe(false) // only two
    expect(setupPending(s)).toEqual([1])
    s = play(s, 1, { type: 'flip', slot: 1 })
    expect(s.phase).toBe('draw')
    expect(s.turn).toBe(0) // 10 beats 6
  })
})

describe('turns', () => {
  it('discard pile card must be swapped in; old card goes face up on the discard', () => {
    let s = rigged(Array(12).fill(9), Array(12).fill(1))
    s = play(s, 0, { type: 'draw', from: 'discard' })
    expect(s.held).toBe(7)
    expect(applyCaljoMove(s, 0, { type: 'discard' }).ok).toBe(false)
    s = play(s, 0, { type: 'swap', slot: 3 })
    expect(s.grids[0][3]).toEqual({ value: 7, up: true })
    expect(s.discard.at(-1)).toBe(9)
    expect(s.turn).toBe(1)
  })
  it('a deck card can be discarded, then a card must be flipped', () => {
    let s = rigged(Array(12).fill(9), Array(12).fill(1))
    s = play(s, 0, { type: 'draw', from: 'deck' })
    s = play(s, 0, { type: 'discard' })
    expect(s.turn).toBe(0)
    expect(s.phase).toBe('flip')
    s = play(s, 0, { type: 'flip', slot: 5 })
    expect(s.grids[0][5]!.up).toBe(true)
    expect(s.turn).toBe(1)
  })
  it('three matching face-up cards in a column are discarded', () => {
    const g = [4, 1, 1, 1, 4, 2, 2, 2, 3, 3, 3, 3] // column 0 is 4,4,3
    let s = rigged(g, Array(12).fill(1), { deck: [4] })
    s.grids[0][0]!.up = true
    s.grids[0][4]!.up = true
    s = play(s, 0, { type: 'draw', from: 'deck' })
    s = play(s, 0, { type: 'swap', slot: 8 })
    expect([s.grids[0][0], s.grids[0][4], s.grids[0][8]]).toEqual([null, null, null])
    expect(s.discard.slice(-4)).toEqual([3, 4, 4, 4]) // swapped card first, then the column
    expect(s.history.some((h) => h.type === 'clear' && h.column === 0)).toBe(true)
  })
})

describe('round end', () => {
  it('other player gets one last turn; finisher doubles when not lowest', () => {
    // Player 0 has 11 cards up, one down (no matching columns); player 1's zeros clear at the reveal.
    let s = rigged([1, 1, 1, 1, 2, 2, 2, 2, 0, 0, 0, -1], Array(12).fill(0), { deck: [2, 1] })
    s.grids[0].forEach((c, i) => (c!.up = i !== 11))
    s = play(s, 0, { type: 'draw', from: 'deck' }) // draws 1
    s = play(s, 0, { type: 'swap', slot: 11 })
    expect(s.finisher).toBe(0)
    expect(s.turn).toBe(1)
    s = play(s, 1, { type: 'draw', from: 'deck' }) // draws 2
    s = play(s, 1, { type: 'swap', slot: 0 })
    expect(s.results.length).toBe(1)
    const r = s.results[0]
    expect(r.raw).toEqual([13, 2])
    expect(r.doubled).toBe(true)
    expect(s.totals).toEqual([26, 2])
    expect(s.round).toBe(2)
    expect(s.phase).toBe('setup')
    expect(s.starter).toBe(0) // the finisher starts the next round
  })
  it('no doubling when the finisher is strictly lowest; game ends at 100, lowest wins', () => {
    let s = rigged(Array(12).fill(0), Array(12).fill(9), { deck: [0, 0] })
    s.totals = [10, 95]
    s.grids[0].forEach((c, i) => (c!.up = i !== 11))
    s = play(s, 0, { type: 'draw', from: 'deck' })
    s = play(s, 0, { type: 'swap', slot: 11 })
    s = play(s, 1, { type: 'draw', from: 'deck' })
    s = play(s, 1, { type: 'swap', slot: 0 })
    expect(s.results[0].doubled).toBe(false)
    expect(s.status).toBe('finished')
    expect(s.winner).toBe(0)
  })
  it('quick game ends after one round', () => {
    let s = rigged(Array(12).fill(0), Array(12).fill(1), { deck: [0, 0] })
    s.quick = true
    s.grids[0].forEach((c, i) => (c!.up = i !== 11))
    s = play(s, 0, { type: 'draw', from: 'deck' })
    s = play(s, 0, { type: 'swap', slot: 11 })
    s = play(s, 1, { type: 'draw', from: 'deck' })
    s = play(s, 1, { type: 'swap', slot: 0 })
    expect(s.status).toBe('finished')
    expect(s.endReason).toBe('quick')
  })
  it('reshuffles the discard pile when the deck runs out', () => {
    let s = rigged(Array(12).fill(1), Array(12).fill(1), { deck: [], discard: [3, 4, 6] })
    s = play(s, 0, { type: 'draw', from: 'deck' })
    expect(s.held).not.toBe(6)
    expect(s.discard).toEqual([6])
    expect(s.deck.length).toBe(1)
    expect(visibleSum(s.grids[0])).toBe(0)
  })
})
