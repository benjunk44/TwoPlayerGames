// Sea Battle: each player hides a fleet on a 10x10 grid, then players take turns firing one shot.
// Both players place their fleets at the same time; once both are ready, the player who won
// the coin flip (state.turn) fires first.

export type PlayerIndex = 0 | 1
export const GRID = 10

export const FLEET = [
  { name: 'Carrier', size: 5 },
  { name: 'Battleship', size: 4 },
  { name: 'Cruiser', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Destroyer', size: 2 },
] as const

export interface Ship {
  size: number
  cells: number[] // index = row * 10 + col
}

// loose: Callie's perk -- her ships may be split into single squares placed anywhere.
export type BattleMove = { type: 'place'; ships: Ship[]; loose?: boolean } | { type: 'fire'; cell: number } | { type: 'resign' }

export interface BattleRecord {
  player: PlayerIndex
  type: 'place' | 'fire' | 'resign'
  cell?: number
  hit?: boolean
  sunk?: string // ship name, when this shot sank it
}

export interface BattleState {
  phase: 'setup' | 'battle'
  fleets: [Ship[] | null, Ship[] | null]
  shots: [number[], number[]] // shots[p] = cells player p has fired at
  turn: PlayerIndex
  history: BattleRecord[]
  status: 'active' | 'finished'
  winner: PlayerIndex | null
  endReason?: 'sunk' | 'resigned'
}

export type Rng = () => number

export function newBattleGame(): BattleState {
  return {
    phase: 'setup',
    fleets: [null, null],
    shots: [[], []],
    turn: 0,
    history: [],
    status: 'active',
    winner: null,
  }
}

const row = (i: number) => Math.floor(i / GRID)
const col = (i: number) => i % GRID

/** Cells for a ship of `size` starting at `start`, or null if it would leave the grid. */
export function shipCells(start: number, size: number, vertical: boolean): number[] | null {
  const cells: number[] = []
  for (let k = 0; k < size; k++) {
    const r = row(start) + (vertical ? k : 0)
    const c = col(start) + (vertical ? 0 : k)
    if (r >= GRID || c >= GRID) return null
    cells.push(r * GRID + c)
  }
  return cells
}

/** Why a fleet layout is invalid, or null. With `loose`, ships needn't be straight or in one piece. */
export function fleetError(ships: Ship[], loose = false): string | null {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return 'Place all five ships.'
  const used = new Set<number>()
  for (let i = 0; i < FLEET.length; i++) {
    const ship = ships[i]
    if (!ship || ship.size !== FLEET[i].size || ship.cells.length !== ship.size) return 'Ship sizes are wrong.'
    const sorted = [...ship.cells].sort((a, b) => a - b)
    if (sorted.some((c) => !Number.isInteger(c) || c < 0 || c >= GRID * GRID)) return 'Ships must be on the grid.'
    const horizontal = sorted.every((c, k) => row(c) === row(sorted[0]) && c === sorted[0] + k)
    const vertical = sorted.every((c, k) => c === sorted[0] + k * GRID)
    if (!loose && !horizontal && !vertical) return 'Each ship must be a straight line.'
    for (const c of sorted) {
      if (used.has(c)) return 'Ships can’t overlap.'
      used.add(c)
    }
  }
  return null
}

export function randomFleet(rng: Rng = Math.random): Ship[] {
  for (;;) {
    const used = new Set<number>()
    const ships: Ship[] = []
    let ok = true
    for (const { size } of FLEET) {
      let placed = false
      for (let attempt = 0; attempt < 200 && !placed; attempt++) {
        const cells = shipCells(Math.floor(rng() * GRID * GRID), size, rng() < 0.5)
        if (cells && cells.every((c) => !used.has(c))) {
          cells.forEach((c) => used.add(c))
          ships.push({ size, cells })
          placed = true
        }
      }
      if (!placed) ok = false
    }
    if (ok) return ships
  }
}

export function isSunk(ship: Ship, shots: number[]): boolean {
  return ship.cells.every((c) => shots.includes(c))
}

/** How many of player p's ships are still afloat. */
export function shipsLeft(state: BattleState, p: PlayerIndex): number {
  const fleet = state.fleets[p]
  if (!fleet) return FLEET.length
  const enemyShots = state.shots[p === 0 ? 1 : 0]
  return fleet.filter((s) => !isSunk(s, enemyShots)).length
}

export type BattleResult = { ok: true; state: BattleState } | { ok: false; error: string }

export function applyBattleMove(state: BattleState, player: PlayerIndex, move: BattleMove): BattleResult {
  if (state.status !== 'active') return { ok: false, error: 'This game is over.' }
  const other: PlayerIndex = player === 0 ? 1 : 0
  const next = structuredClone(state)

  if (move.type === 'resign') {
    next.history.push({ player, type: 'resign' })
    next.status = 'finished'
    next.winner = other
    next.endReason = 'resigned'
    return { ok: true, state: next }
  }
  if (move.type === 'place') {
    // Either player may place during setup, in any order.
    if (state.phase !== 'setup' || state.fleets[player]) return { ok: false, error: 'Your fleet is already placed.' }
    const err = fleetError(move.ships, !!move.loose)
    if (err) return { ok: false, error: err }
    next.fleets[player] = move.ships.map((s) => ({ size: s.size, cells: [...s.cells] }))
    next.history.push({ player, type: 'place' })
    if (next.fleets[other]) next.phase = 'battle' // turn stays with the coin-flip winner
    return { ok: true, state: next }
  }
  if (state.turn !== player) return { ok: false, error: "It's not your turn." }

  // fire
  if (state.phase !== 'battle') return { ok: false, error: 'Both fleets must be placed first.' }
  const cell = move.cell
  if (!Number.isInteger(cell) || cell < 0 || cell >= GRID * GRID) return { ok: false, error: 'Pick a square.' }
  if (state.shots[player].includes(cell)) return { ok: false, error: 'You already fired there.' }

  next.shots[player].push(cell)
  const enemy = next.fleets[other]!
  const shipIndex = enemy.findIndex((s) => s.cells.includes(cell))
  const hit = shipIndex !== -1
  const sunk = hit && isSunk(enemy[shipIndex], next.shots[player]) ? FLEET[shipIndex].name : undefined
  next.history.push({ player, type: 'fire', cell, hit, ...(sunk ? { sunk } : {}) })

  if (enemy.every((s) => isSunk(s, next.shots[player]))) {
    next.status = 'finished'
    next.winner = player
    next.endReason = 'sunk'
  } else {
    next.turn = other
  }
  return { ok: true, state: next }
}
