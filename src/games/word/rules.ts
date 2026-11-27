// Tile Words — board layout, tile set, and letter values (classic layout and tile set).

export const BOARD_SIZE = 15
export const CENTER = 7 * BOARD_SIZE + 7
export const RACK_SIZE = 7
export const FULL_RACK_BONUS = 50
export const BLANK = '?'

export type Bonus = 'TW' | 'DW' | 'TL' | 'DL' | 'START' | null

// One quadrant (rows/cols 0-7) of the classic bonus-square layout; mirrored into the other three.
const QUADRANT: Record<Exclude<Bonus, null | 'START'>, [number, number][]> = {
  TW: [[0, 0], [0, 7], [7, 0]],
  DW: [[1, 1], [2, 2], [3, 3], [4, 4]],
  TL: [[1, 5], [5, 1], [5, 5]],
  DL: [[0, 3], [3, 0], [2, 6], [6, 2], [3, 7], [7, 3], [6, 6]],
}

export const BONUS_SQUARES: Bonus[] = (() => {
  const squares: Bonus[] = new Array(BOARD_SIZE * BOARD_SIZE).fill(null)
  const last = BOARD_SIZE - 1
  for (const [bonus, coords] of Object.entries(QUADRANT) as [Bonus, [number, number][]][]) {
    for (const [r, c] of coords) {
      for (const [rr, cc] of [[r, c], [r, last - c], [last - r, c], [last - r, last - c]]) {
        squares[rr * BOARD_SIZE + cc] = bonus
      }
    }
  }
  squares[CENTER] = 'START'
  return squares
})()

// [count, points] -- the standard English tile set.
export const TILE_SET: Record<string, [number, number]> = {
  A: [9, 1], B: [2, 3], C: [2, 3], D: [4, 2], E: [12, 1], F: [2, 4], G: [3, 2],
  H: [2, 4], I: [9, 1], J: [1, 8], K: [1, 5], L: [4, 1], M: [2, 3], N: [6, 1],
  O: [8, 1], P: [2, 3], Q: [1, 10], R: [6, 1], S: [4, 1], T: [6, 1], U: [4, 1],
  V: [2, 4], W: [2, 4], X: [1, 8], Y: [2, 4], Z: [1, 10], [BLANK]: [2, 0],
}

export function letterPoints(letter: string): number {
  return TILE_SET[letter]?.[1] ?? 0
}

export function fullBag(): string[] {
  const bag: string[] = []
  for (const [letter, [count]] of Object.entries(TILE_SET)) {
    for (let i = 0; i < count; i++) bag.push(letter)
  }
  return bag
}
