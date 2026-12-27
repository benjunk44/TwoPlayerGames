import { describe, expect, it } from 'vitest'
import { applyTwentyTwoMove, cardPoints, checkPlay, fullDeck, newTwentyTwoGame, type PlayerIndex, type TwentyTwoMove, type TwentyTwoState } from './engine'

function play(s: TwentyTwoState, p: PlayerIndex, m: TwentyTwoMove): TwentyTwoState {
  const r = applyTwentyTwoMove(s, p, m, () => 0.42)
  if (!r.ok) throw new Error(r.error)
  return r.state
}
/** A hand in the play phase with chosen cards; player 0 leads. */
function rigged(h0: string[], h1: string[]): TwentyTwoState {
  const s = newTwentyTwoGame(() => 0.42)
  s.hands = [h0, h1]
  s.phase = 'play'
  s.exchanged = [true, true]
  s.dealer = 1
  s.turn = 0
  return s
}

describe('setup', () => {
  it('deals 7 each from 52 and exchanges non-dealer first', () => {
    expect(fullDeck().length).toBe(52)
    let s = newTwentyTwoGame()
    expect(s.hands[0].length).toBe(7)
    expect(s.deck.length).toBe(38)
    expect(s.turn).toBe(0) // dealer is 1
    const swap = s.hands[0].slice(0, 3)
    s = play(s, 0, { type: 'exchange', cards: swap })
    expect(s.hands[0].length).toBe(7)
    expect(s.hands[0].some((c) => swap.includes(c))).toBe(false)
    const rec = s.history.at(-1)!
    expect(rec.out).toEqual(swap)
    expect(rec.got!.length).toBe(3)
    expect(rec.got!.every((c) => s.hands[0].includes(c))).toBe(true)
    expect(s.deck.length).toBe(35)
    expect(s.turn).toBe(1)
    s = play(s, 1, { type: 'exchange', cards: [] })
    expect(s.phase).toBe('play')
    expect(s.turn).toBe(0)
  })
  it('card points', () => {
    expect([cardPoints('AS'), cardPoints('KH'), cardPoints('JD'), cardPoints('TC'), cardPoints('7S')]).toEqual([11, 10, 10, 10, 7])
  })
})

describe('tricks', () => {
  it('lead must be one rank and keep a card back', () => {
    const s = rigged(['QS', 'QH'], ['2S', '3S'])
    expect(checkPlay(s, 0, ['QS', 'QH']).error).toMatch(/Keep at least one/)
    expect(checkPlay(s, 0, ['QS']).error).toBe(null)
    const t = rigged(['QS', '9H', '4C'], ['2S', '3S', '5S'])
    expect(checkPlay(t, 0, ['QS', '9H']).error).toMatch(/same rank/)
  })
  it('follower must match or beat, or play lowest; ties go to the follower', () => {
    let s = rigged(['9S', '9H', '4C', '5C'], ['9D', '9C', '2S', '3S'])
    s = play(s, 0, { type: 'play', cards: ['9S', '9H'] })
    expect(checkPlay(s, 1, ['9D']).error).toMatch(/2 cards/)
    expect(checkPlay(s, 1, ['9D', '2S']).error).not.toBe(null) // neither a set nor the lowest two
    s = play(s, 1, { type: 'play', cards: ['9D', '9C'] })
    expect(s.lastTrick!.winner).toBe(1)
    expect(s.turn).toBe(1)
  })
  it('a mix of higher cards beats a pair (Q + A over 10 + 10)', () => {
    let s = rigged(['TS', 'TH', '4C', '5C'], ['QD', 'AC', '2S', '3S'])
    s = play(s, 0, { type: 'play', cards: ['TS', 'TH'] })
    expect(checkPlay(s, 1, ['QD', 'AC'])).toEqual({ error: null, beat: true })
    expect(checkPlay(s, 1, ['QD', '3S']).error).not.toBe(null) // 3 is lower and not the lowest two
    s = play(s, 1, { type: 'play', cards: ['QD', 'AC'] })
    expect(s.lastTrick!.winner).toBe(1)
  })
  it('playing your lowest cards loses the trick', () => {
    let s = rigged(['KS', '4C', '3H'], ['5D', '2S', '8C'])
    s = play(s, 0, { type: 'play', cards: ['KS'] })
    expect(checkPlay(s, 1, ['5D']).error).not.toBe(null)
    s = play(s, 1, { type: 'play', cards: ['2S'] })
    expect(s.lastTrick!.winner).toBe(0)
    expect(s.turn).toBe(0)
  })
})

describe('last trick', () => {
  it('winner takes their final card as a penalty and deals next; 22 knocks out', () => {
    let s = rigged(['KS', '3H'], ['5D', '2S'])
    s = play(s, 0, { type: 'play', cards: ['3H'] })
    s = play(s, 1, { type: 'play', cards: ['5D'] }) // beats: player 1 leads the last trick
    s = play(s, 1, { type: 'play', cards: ['2S'] })
    s = play(s, 0, { type: 'play', cards: ['KS'] }) // player 0 wins the last trick with a K
    expect(s.points).toEqual([10, 0])
    expect(s.penalties[0]).toEqual(['KS'])
    expect(s.hand).toBe(2)
    expect(s.dealer).toBe(0)
    expect(s.turn).toBe(1)
    expect(s.phase).toBe('exchange')
    expect(s.handSize).toBe(10) // a K penalty deals 10 cards each next hand
    expect(s.hands[0].length).toBe(10)
    expect(s.hands[1].length).toBe(10)
    expect([...s.hands[0], ...s.hands[1], ...s.deck]).not.toContain('KS')

    s.hands = [['AH'], ['4D']]
    s.phase = 'play'
    s.turn = 1
    s.points = [12, 0]
    s = play(s, 1, { type: 'play', cards: ['4D'] })
    s = play(s, 0, { type: 'play', cards: ['AH'] })
    expect(s.points[0]).toBe(23)
    expect(s.status).toBe('finished')
    expect(s.winner).toBe(1)
  })
  it('a 5 penalty deals 5 cards next hand, an Ace 11', () => {
    for (const [card, size] of [['5H', 5], ['AH', 11], ['2C', 2]] as const) {
      let s = rigged(['2D'], [card])
      s = play(s, 0, { type: 'play', cards: ['2D'] })
      s = play(s, 1, { type: 'play', cards: [card] }) // player 1 wins the last trick
      expect(s.points[1]).toBe(size)
      expect(s.hands[0].length).toBe(size)
      expect(s.hands[1].length).toBe(size)
    }
  })
  it('a tie on the last trick penalizes both players', () => {
    let s = rigged(['3D'], ['3C'])
    s = play(s, 0, { type: 'play', cards: ['3D'] })
    s = play(s, 1, { type: 'play', cards: ['3C'] })
    expect(s.points).toEqual([3, 3])
    expect(s.penalties).toEqual([['3D'], ['3C']])
    expect(s.results[0].tie).toBe(true)
    expect(s.hands[0].length).toBe(3)
    expect(s.dealer).toBe(0) // the deal passes along after a tie
  })
  it('a tie that puts both over 22: lower total wins, equal is a tie game', () => {
    let s = rigged(['KD'], ['KC'])
    s.points = [15, 12]
    s = play(s, 0, { type: 'play', cards: ['KD'] })
    s = play(s, 1, { type: 'play', cards: ['KC'] })
    expect(s.status).toBe('finished')
    expect(s.winner).toBe(1)
    let t = rigged(['KD'], ['KC'])
    t.points = [14, 14]
    t = play(t, 0, { type: 'play', cards: ['KD'] })
    t = play(t, 1, { type: 'play', cards: ['KC'] })
    expect(t.winner).toBe(null)
  })
})
