import { describe, expect, it } from 'vitest'
import {
  applyRummyMove,
  canUseCard,
  arrangeLayoff,
  arrangeMeld,
  fullDeck,
  meldPoints,
  newRummyGame,
  type RummyMove,
  type RummyState,
} from './engine'

/** A game with chosen hands/stock/discard, player 0 to draw. */
function custom(h0: string[], h1: string[], discard: string[] = ['2C'], deck: string[] = ['3C', '4C', '5D', '9S']): RummyState {
  const s = newRummyGame(() => 0.42)
  s.hands = [h0, h1]
  s.discard = discard
  s.deck = deck
  s.turn = 0
  s.phase = 'draw'
  return s
}

function run(s: RummyState, moves: [0 | 1, RummyMove][]): RummyState {
  for (const [p, m] of moves) {
    const r = applyRummyMove(s, p, m, () => 0.42)
    if (!r.ok) throw new Error(`${JSON.stringify(m)}: ${r.error}`)
    s = r.state
  }
  return s
}

describe('deck and deal', () => {
  it('has 54 cards with 2 jokers', () => {
    expect(fullDeck()).toHaveLength(54)
    expect(fullDeck().filter((c) => c.startsWith('X'))).toHaveLength(2)
  })
  it('deals 13 each and turns one card up', () => {
    const s = newRummyGame()
    expect(s.hands[0]).toHaveLength(13)
    expect(s.hands[1]).toHaveLength(13)
    expect(s.discard).toHaveLength(1)
    expect(s.deck).toHaveLength(54 - 27)
  })
})

describe('meld shapes', () => {
  it('sets and runs', () => {
    expect(arrangeMeld(['7S', '7H', '7D'])?.kind).toBe('set')
    expect(arrangeMeld(['5H', '6H', '7H'])?.kind).toBe('run')
    expect(arrangeMeld(['5H', '6H', '7S'])).toBe(null)
    expect(arrangeMeld(['5H', '7H', '9H'])).toBe(null)
  })
  it('jokers fill gaps and extend runs', () => {
    const r = arrangeMeld(['5H', 'X1', '7H'])
    expect(r?.cards.map((c) => c.rank)).toEqual([5, 6, 7])
    const r2 = arrangeMeld(['5H', '6H', 'X1'])
    expect(r2?.cards.map((c) => c.rank)).toEqual([5, 6, 7])
  })
  it('aces are low or high but never wrap', () => {
    expect(arrangeMeld(['AS', '2S', '3S'])?.cards[0].rank).toBe(1)
    expect(arrangeMeld(['QS', 'KS', 'AS'])?.cards.at(-1)?.rank).toBe(14)
    expect(arrangeMeld(['KS', 'AS', '2S'])).toBe(null)
  })
  it('scores aces 5 low, 15 high', () => {
    expect(meldPoints('AS', 1, 'run')).toBe(5)
    expect(meldPoints('AS', 14, 'run')).toBe(15)
    expect(meldPoints('AS', 1, 'set')).toBe(15)
    expect(meldPoints('X1', 7, 'run')).toBe(15)
    expect(meldPoints('KD', 13, 'run')).toBe(10)
  })
  it('lays off on sets and runs', () => {
    const set = { id: 1, kind: 'set' as const, cards: ['7S', '7H', '7D'].map((card) => ({ card, owner: 0 as const, rank: 7 })) }
    expect(arrangeLayoff(set, ['7C'])).not.toBe(null)
    expect(arrangeLayoff(set, ['8C'])).toBe(null)
    const runMeld = { id: 2, kind: 'run' as const, suit: 'H', cards: [5, 6, 7].map((r) => ({ card: `${r}H`, owner: 0 as const, rank: r })) }
    expect(arrangeLayoff(runMeld, ['8H'])?.cards[0].rank).toBe(8)
    expect(arrangeLayoff(runMeld, ['4H'])?.cards[0].rank).toBe(4)
    expect(arrangeLayoff(runMeld, ['9H'])).toBe(null)
    expect(arrangeLayoff(runMeld, ['8S'])).toBe(null)
  })
})

describe('turns', () => {
  it('draw, meld, discard passes the turn', () => {
    const s = run(custom(['7S', '7H', '7D', 'KC'], ['2H', '3H']), [
      [0, { type: 'draw', from: 'stock' }],
      [0, { type: 'meld', cards: ['7S', '7H', '7D'] }],
      [0, { type: 'discard', card: 'KC' }],
    ])
    expect(s.turn).toBe(1)
    expect(s.melds).toHaveLength(1)
    expect(s.hands[0]).toEqual(['9S'])
  })
  it('remembers the drawn card(s) until the discard', () => {
    let s = run(custom(['7S', '7H', '7D', 'KC'], ['2H']), [[0, { type: 'draw', from: 'stock' }]])
    expect(s.justDrawn).toEqual(['9S'])
    s = run(s, [[0, { type: 'discard', card: 'KC' }]])
    expect(s.justDrawn).toBe(null)
  })
  it('must draw before melding or discarding', () => {
    const s = custom(['7S', '7H', '7D', 'KC'], ['2H'])
    expect(applyRummyMove(s, 0, { type: 'discard', card: 'KC' }).ok).toBe(false)
  })
  it('taking from deep in the discard pile forces a meld of that card', () => {
    let s = custom(['8H', '9H', 'KC', 'QD'], ['2H'], ['2C', '7H', '4S', '5D'])
    s = run(s, [[0, { type: 'draw', from: 'discard', index: 1 }]])
    expect(s.hands[0]).toHaveLength(7)
    expect(s.mustMeld).toBe('7H')
    expect(applyRummyMove(s, 0, { type: 'discard', card: 'KC' })).toMatchObject({ ok: false })
    s = run(s, [
      [0, { type: 'meld', cards: ['7H', '8H', '9H'] }],
      [0, { type: 'discard', card: 'KC' }],
    ])
    expect(s.mustMeld).toBe(null)
  })
  it("can't take a deep discard you couldn't meld", () => {
    const s = custom(['KC', 'QD', '2H', '9S'], ['2D'], ['2C', '7H', '4S', '5D'])
    expect(applyRummyMove(s, 0, { type: 'draw', from: 'discard', index: 1 })).toMatchObject({ ok: false })
    // Taking just the top card is always allowed.
    expect(applyRummyMove(s, 0, { type: 'draw', from: 'discard', index: 3 }).ok).toBe(true)
  })
  it('canUseCard finds sets, runs (with jokers and aces) and lay-offs', () => {
    expect(canUseCard('7H', ['7H', '7S', '7D'], [])).toBe(true)
    expect(canUseCard('7H', ['7H', '8H', '9H'], [])).toBe(true)
    expect(canUseCard('7H', ['7H', '9H', 'X1'], [])).toBe(true)
    expect(canUseCard('AH', ['AH', 'KH', 'QH'], [])).toBe(true)
    expect(canUseCard('7H', ['7H', '9H', 'KS'], [])).toBe(false)
    const set = { id: 1, kind: 'set' as const, cards: ['7S', '7D', '7C'].map((card) => ({ card, owner: 1 as const, rank: 7 })) }
    expect(canUseCard('7H', ['7H', '2S'], [set])).toBe(true)
  })
  it('cannot meld the last card — going out needs a discard', () => {
    const s = run(custom(['7S', '7H', '7D'], ['2H'], ['2C'], ['3C', '4C', '5D']), [[0, { type: 'draw', from: 'stock' }]])
    // Hand: 7S 7H 7D 5D -> melding the three 7s leaves 5D to discard: allowed.
    const ok = applyRummyMove(s, 0, { type: 'meld', cards: ['7S', '7H', '7D'] })
    expect(ok.ok).toBe(true)
    if (!ok.ok) return
    // Laying off the last card would empty the hand: not allowed.
    expect(applyRummyMove(ok.state, 0, { type: 'layoff', meldId: ok.state.melds[0].id, cards: ['5D'] }).ok).toBe(false)
  })
})

describe('scoring', () => {
  it('round end scores melds minus cards in hand, then deals a new round', () => {
    // Stock pops from the end: 9S, then 4C, then 3C.
    const s = run(custom(['7S', '7H', '7D', '7C', 'KC'], ['QH', 'AD', '3H'], ['2C'], ['3C', '4C', '9S']), [
      [0, { type: 'draw', from: 'stock' }], // 9S
      [0, { type: 'meld', cards: ['7S', '7H', '7D', '7C'] }], // 28 points
      [0, { type: 'discard', card: 'KC' }],
      [1, { type: 'draw', from: 'stock' }], // 4C
      [1, { type: 'discard', card: '4C' }],
      [0, { type: 'draw', from: 'stock' }], // 3C -- stock now empty
      [0, { type: 'discard', card: '9S' }], // round ends
    ])
    // Player 0: 28 melded, 3C left (3). Player 1: QH + AD + 3H left = 10 + 15 + 3 = 28.
    expect(s.lastRound).toMatchObject({ melded: [28, 0], inHand: [3, 28], score: [25, -28], wentOut: null })
    expect(s.totals).toEqual([25, -28])
    expect(s.roundScores).toEqual([{ round: 1, score: [25, -28] }])
    // The final table and hands are kept for the round summary.
    expect(s.lastRound!.melds![0].cards.map((c) => c.card)).toEqual(['7S', '7H', '7D', '7C'])
    expect(s.lastRound!.hands).toEqual([['3C'], ['QH', 'AD', '3H']])
    expect(s.lastRound!.lastDiscard).toBe('9S')
    expect(s.round).toBe(2)
    expect(s.hands[0]).toHaveLength(13)
  })
  it('going out with a final discard ends the round', () => {
    const t = run(custom(['8S', '8H', '8D', 'KC'], ['QH', '2H'], ['2C'], ['3C', '8C']), [
      [0, { type: 'draw', from: 'stock' }], // 8C
      [0, { type: 'meld', cards: ['8S', '8H', '8D', '8C'] }],
      [0, { type: 'discard', card: 'KC' }], // hand empty -> went out
    ])
    expect(t.lastRound).toMatchObject({ wentOut: 0, melded: [32, 0], inHand: [0, 12], score: [32, -12] })
  })
  it('reaching 500 ends the game', () => {
    const s = custom(['7S', '7H', '7D', 'KC'], ['QH'], ['2C'], ['3C', '4C'])
    s.totals = [490, 100]
    const done = run(s, [
      [0, { type: 'draw', from: 'stock' }], // 4C
      [0, { type: 'meld', cards: ['7S', '7H', '7D'] }],
      [0, { type: 'discard', card: 'KC' }],
      [1, { type: 'draw', from: 'stock' }], // 3C -> stock empty
      [1, { type: 'discard', card: '3C' }],
    ])
    expect(done.status).toBe('finished')
    expect(done.winner).toBe(0)
  })
  it('resigning ends the match', () => {
    const r = applyRummyMove(newRummyGame(), 1, { type: 'resign' })
    expect(r.ok && r.state.winner).toBe(0)
  })
})

describe('undo', () => {
  it('takes back a meld, then a lay-off, in reverse order', () => {
    let s = run(custom(['7S', '7H', '7D', '7C', 'KC', '2D'], ['2H']), [
      [0, { type: 'draw', from: 'stock' }],
      [0, { type: 'meld', cards: ['7S', '7H', '7D'] }],
      [0, { type: 'layoff', meldId: 1, cards: ['7C'] }],
    ])
    s = run(s, [[0, { type: 'undo' }]])
    expect(s.melds[0].cards.map((c) => c.card)).toEqual(['7S', '7H', '7D'])
    expect(s.hands[0]).toContain('7C')
    s = run(s, [[0, { type: 'undo' }]])
    expect(s.melds).toHaveLength(0)
    expect(s.hands[0].sort()).toEqual(['2D', '7C', '7D', '7H', '7S', '9S', 'KC'].sort())
    // Nothing left to undo (the draw can't be taken back).
    expect(applyRummyMove(s, 0, { type: 'undo' }).ok).toBe(false)
  })
  it('undoing a meld of the must-meld card brings the requirement back', () => {
    let s = run(custom(['8H', '9H', 'KC', 'QD'], ['2H'], ['2C', '7H', '4S', '5D']), [
      [0, { type: 'draw', from: 'discard', index: 1 }],
      [0, { type: 'meld', cards: ['7H', '8H', '9H'] }],
    ])
    expect(s.mustMeld).toBe(null)
    s = run(s, [[0, { type: 'undo' }]])
    expect(s.mustMeld).toBe('7H')
    expect(applyRummyMove(s, 0, { type: 'discard', card: 'KC' }).ok).toBe(false)
  })
  it("can't undo after discarding or on the opponent's turn", () => {
    const s = run(custom(['7S', '7H', '7D', 'KC', '2D'], ['2H', '3H']), [
      [0, { type: 'draw', from: 'stock' }],
      [0, { type: 'meld', cards: ['7S', '7H', '7D'] }],
      [0, { type: 'discard', card: 'KC' }],
    ])
    expect(applyRummyMove(s, 0, { type: 'undo' }).ok).toBe(false)
    expect(applyRummyMove(s, 1, { type: 'undo' }).ok).toBe(false)
  })
})

describe('turn stamps', () => {
  it('records the turn each meld card was laid down', () => {
    const s = run(custom(['7S', '7H', '7D', 'KC', '2D'], ['7C', '3H', '4H']), [
      [0, { type: 'draw', from: 'stock' }],
      [0, { type: 'meld', cards: ['7S', '7H', '7D'] }],
      [0, { type: 'discard', card: 'KC' }],
      [1, { type: 'draw', from: 'stock' }],
      [1, { type: 'layoff', meldId: 1, cards: ['7C'] }],
    ])
    const turns = Object.fromEntries(s.melds[0].cards.map((c) => [c.card, c.turn]))
    expect(turns['7S']).toBe(s.turnNumber - 1)
    expect(turns['7C']).toBe(s.turnNumber)
  })
})
