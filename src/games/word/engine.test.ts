import { describe, expect, it } from 'vitest'
import { applyMove, evaluatePlay, newGame, type Placement, type WordGameState } from './engine'
import { BONUS_SQUARES, CENTER, fullBag, BOARD_SIZE } from './rules'
import { isWord } from './dictionary'

const DICT = new Set(['CAT', 'CATS', 'AT', 'TA', 'HAT', 'AH', 'ACT', 'TAB', 'SAT', 'QI'])
const check = (w: string) => DICT.has(w)

const idx = (r: number, c: number) => r * BOARD_SIZE + c

/** Builds a placement list for a word starting at (r, c). */
function word(text: string, r: number, c: number, dir: 'h' | 'v' = 'h'): Placement[] {
  return [...text].map((letter, i) => ({
    index: dir === 'h' ? idx(r, c + i) : idx(r + i, c),
    letter,
    blank: false,
  }))
}

function stateWithRacks(r0: string, r1: string): WordGameState {
  const s = newGame(() => 0.5)
  s.racks = [[...r0], [...r1]]
  return s
}

describe('board & tiles', () => {
  it('has 100 tiles', () => expect(fullBag()).toHaveLength(100))
  it('board layout is symmetric with a start star', () => {
    expect(BONUS_SQUARES[CENTER]).toBe('START')
    for (let r = 0; r < 15; r++)
      for (let c = 0; c < 15; c++) {
        expect(BONUS_SQUARES[idx(r, c)]).toBe(BONUS_SQUARES[idx(14 - r, 14 - c)])
        expect(BONUS_SQUARES[idx(r, c)]).toBe(BONUS_SQUARES[idx(c, r)])
      }
  })
  it('uses the classic bonus layout', () => {
    expect(BONUS_SQUARES[idx(0, 0)]).toBe('TW')
    expect(BONUS_SQUARES[idx(0, 7)]).toBe('TW')
    expect(BONUS_SQUARES[idx(1, 1)]).toBe('DW')
    expect(BONUS_SQUARES[idx(1, 5)]).toBe('TL')
    expect(BONUS_SQUARES[idx(0, 3)]).toBe('DL')
    expect(BONUS_SQUARES[idx(7, 3)]).toBe('DL')
    const count = (b: string) => BONUS_SQUARES.filter((x) => x === b).length
    expect([count('TW'), count('DW'), count('TL'), count('DL')]).toEqual([8, 16, 12, 24])
  })
  it('deals 7 tiles each', () => {
    const s = newGame()
    expect(s.racks[0]).toHaveLength(7)
    expect(s.racks[1]).toHaveLength(7)
    expect(s.bag).toHaveLength(86)
  })
})

describe('first move', () => {
  it('must cover the center', () => {
    const s = stateWithRacks('CATXXXX', 'AAAAAAA')
    const r = evaluatePlay(s, 0, word('CAT', 0, 0), check)
    expect(r.ok).toBe(false)
  })
  it('scores with the double-word start square', () => {
    const s = stateWithRacks('CATXXXX', 'AAAAAAA')
    const r = evaluatePlay(s, 0, word('CAT', 7, 6), check)
    // C3 A1 T1 = 5, doubled by the start star
    expect(r).toMatchObject({ ok: true, score: 10 })
  })
  it('rejects words not in the dictionary', () => {
    const s = stateWithRacks('TCAXXXX', 'AAAAAAA')
    const r = evaluatePlay(s, 0, word('TCA', 7, 6), check)
    expect(r).toMatchObject({ ok: false, invalidWords: ['TCA'] })
  })
  it('rejects tiles not on the rack', () => {
    const s = stateWithRacks('XXXXXXX', 'AAAAAAA')
    expect(evaluatePlay(s, 0, word('CAT', 7, 6), check).ok).toBe(false)
  })
  it('rejects gaps and diagonals', () => {
    const s = stateWithRacks('CATXXXX', 'AAAAAAA')
    const gap = [
      { index: idx(7, 5), letter: 'C', blank: false },
      { index: idx(7, 7), letter: 'A', blank: false },
    ]
    expect(evaluatePlay(s, 0, gap, check).ok).toBe(false)
    const diag = [
      { index: idx(7, 7), letter: 'C', blank: false },
      { index: idx(8, 8), letter: 'A', blank: false },
    ]
    expect(evaluatePlay(s, 0, diag, check).ok).toBe(false)
  })
})

describe('later moves', () => {
  function afterCat(): WordGameState {
    const s = stateWithRacks('CATXXXX', 'SHAXXXX')
    s.bag = []
    const r = applyMove(s, 0, { type: 'play', placements: word('CAT', 7, 6) }, check)
    if (!r.ok) throw new Error(r.error)
    return r.state
  }

  it('advances turn, updates score and rack', () => {
    const s = afterCat()
    expect(s.turn).toBe(1)
    expect(s.scores).toEqual([10, 0])
    expect(s.racks[0]).toEqual(['X', 'X', 'X', 'X'])
  })

  it('extends an existing word (CAT -> CATS)', () => {
    const s = afterCat()
    const r = evaluatePlay(s, 1, [{ index: idx(7, 9), letter: 'S', blank: false }], check)
    // C3 A1 T1 S1 = 6, no bonus on (7,9)
    expect(BONUS_SQUARES[idx(7, 9)]).toBe(null)
    expect(r).toMatchObject({ ok: true, score: 6 })
  })

  it('scores cross words (HAT down through the A of CAT)', () => {
    const s = afterCat()
    const r = evaluatePlay(
      s,
      1,
      [
        { index: idx(6, 7), letter: 'H', blank: false },
        { index: idx(8, 7), letter: 'T', blank: false },
      ],
      check,
    )
    expect(r.ok).toBe(false) // player 1 has no T
    s.racks[1] = ['H', 'T']
    const r2 = evaluatePlay(
      s,
      1,
      [
        { index: idx(6, 7), letter: 'H', blank: false },
        { index: idx(8, 7), letter: 'T', blank: false },
      ],
      check,
    )
    expect(r2).toMatchObject({ ok: true, score: 4 + 1 + 1 }) // H4 A1 T1
  })

  it('must connect to existing tiles', () => {
    const s = afterCat()
    expect(evaluatePlay(s, 1, word('AH', 0, 0), check).ok).toBe(false)
  })

  it("rejects playing out of turn", () => {
    const s = afterCat()
    expect(applyMove(s, 0, { type: 'pass' }, check).ok).toBe(false)
  })

  it('blank tiles score zero', () => {
    const s = stateWithRacks('?ATXXXX', 'AAAAAAA')
    const r = evaluatePlay(
      s,
      0,
      [
        { index: idx(7, 6), letter: 'C', blank: true },
        { index: idx(7, 7), letter: 'A', blank: false },
        { index: idx(7, 8), letter: 'T', blank: false },
      ],
      check,
    )
    expect(r).toMatchObject({ ok: true, score: 4 })
  })
})

describe('exchange, pass, and game end', () => {
  it('exchange keeps tile counts constant', () => {
    const s = newGame(() => 0.3)
    const tiles = s.racks[0].slice(0, 3)
    const r = applyMove(s, 0, { type: 'exchange', tiles }, check)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.racks[0]).toHaveLength(7)
    expect(r.state.bag).toHaveLength(86)
  })

  it('ends after six scoreless turns and subtracts rack values', () => {
    let s = stateWithRacks('QXXXXXX', 'AAAAAAA')
    for (let i = 0; i < 6; i++) {
      const r = applyMove(s, s.turn, { type: 'pass' }, check)
      if (!r.ok) throw new Error(r.error)
      s = r.state
    }
    expect(s.status).toBe('finished')
    expect(s.endReason).toBe('scoreless')
    expect(s.scores).toEqual([-(10 + 8 * 6), -7])
    expect(s.winner).toBe(1)
  })

  it('playing out with an empty bag ends the game and transfers leftover points', () => {
    const s = stateWithRacks('CAT', 'QI')
    s.bag = []
    const r = applyMove(s, 0, { type: 'play', placements: word('CAT', 7, 6) }, check)
    if (!r.ok) throw new Error(r.error)
    expect(r.state.status).toBe('finished')
    expect(r.state.scores).toEqual([10 + 11, -11])
    expect(r.state.winner).toBe(0)
  })

  it('full-rack bonus adds 50', () => {
    DICT.add('ATTACKS')
    const s = stateWithRacks('ATTACKS', 'AAAAAAA')
    const r = evaluatePlay(s, 0, word('ATTACKS', 7, 4), check)
    expect(r.ok && r.bonus).toBe(true)
  })

  it('resigning gives the win to the opponent', () => {
    const s = newGame()
    const r = applyMove(s, 1, { type: 'resign' }, check)
    expect(r.ok && r.state.winner).toBe(0)
  })
})

describe('dictionary', () => {
  it('knows common and two-letter words', () => {
    for (const w of ['cat', 'QI', 'ZA', 'XU', 'QUIZ', 'JOKERS']) expect(isWord(w)).toBe(true)
    expect(isWord('XQZT')).toBe(false)
  })
  it('two-letter words match the official list', () => {
    for (const w of ['OK', 'EW', 'QI', 'ZA']) expect(isWord(w)).toBe(true)
    for (const w of ['ZO', 'CH', 'JA', 'KY']) expect(isWord(w)).toBe(false)
  })
})
