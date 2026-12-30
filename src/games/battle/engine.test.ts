import { describe, expect, it } from 'vitest'
import { FLEET, applyBattleMove, fleetError, newBattleGame, randomFleet, shipsLeft, type BattleState, type Ship } from './engine'

// Ships laid out in rows 0-4, starting at column 0.
const rowsFleet: Ship[] = FLEET.map(({ size }, i) => ({ size, cells: Array.from({ length: size }, (_, k) => i * 10 + k) }))

function setup(): BattleState {
  let s = newBattleGame()
  let r = applyBattleMove(s, 0, { type: 'place', ships: rowsFleet })
  if (!r.ok) throw new Error(r.error)
  s = r.state
  r = applyBattleMove(s, 1, { type: 'place', ships: rowsFleet })
  if (!r.ok) throw new Error(r.error)
  return r.state
}

describe('fleet placement', () => {
  it('accepts a valid fleet and rejects bad ones', () => {
    expect(fleetError(rowsFleet)).toBe(null)
    expect(fleetError(rowsFleet.slice(0, 4))).not.toBe(null)
    const overlap = structuredClone(rowsFleet)
    overlap[4].cells = [0, 1]
    expect(fleetError(overlap)).toMatch(/overlap/)
    const bent = structuredClone(rowsFleet)
    bent[4].cells = [40, 51]
    expect(fleetError(bent)).toMatch(/straight/)
    const wrapped = structuredClone(rowsFleet)
    wrapped[4].cells = [49, 50] // wraps from row 4 to row 5
    expect(fleetError(wrapped)).toMatch(/straight/)
  })
  it("split ships (Callie's perk) are allowed only as a loose placement", () => {
    const scattered = structuredClone(rowsFleet)
    scattered[0].cells = [55, 66, 77, 88, 99] // carrier in single squares
    expect(fleetError(scattered)).toMatch(/straight/)
    expect(fleetError(scattered, true)).toBe(null)
    scattered[4].cells = [40, 55] // still no overlapping
    expect(fleetError(scattered, true)).toMatch(/overlap/)
    const s = applyBattleMove(newBattleGame(), 0, { type: 'place', ships: structuredClone(rowsFleet).map((sh, i) => (i === 0 ? { ...sh, cells: [55, 66, 77, 88, 99] } : sh)), loose: true })
    expect(s.ok).toBe(true)
  })
  it('random fleets are always valid', () => {
    for (let i = 0; i < 50; i++) expect(fleetError(randomFleet())).toBe(null)
  })
  it('both players place in any order; the coin-flip winner fires first', () => {
    for (const first of [0, 1] as const) {
      let s = newBattleGame()
      s.turn = first
      for (const p of [1, 0] as const) {
        expect(s.phase).toBe('setup')
        const r = applyBattleMove(s, p, { type: 'place', ships: rowsFleet })
        if (!r.ok) throw new Error(r.error)
        s = r.state
      }
      expect(s.phase).toBe('battle')
      expect(s.turn).toBe(first)
      expect(applyBattleMove(s, first === 0 ? 1 : 0, { type: 'fire', cell: 0 }).ok).toBe(false)
    }
  })
  it("can't place twice", () => {
    const r = applyBattleMove(newBattleGame(), 1, { type: 'place', ships: rowsFleet })
    if (!r.ok) throw new Error(r.error)
    expect(applyBattleMove(r.state, 1, { type: 'place', ships: rowsFleet }).ok).toBe(false)
  })
  it("can't fire during setup", () => {
    expect(applyBattleMove(newBattleGame(), 0, { type: 'fire', cell: 0 }).ok).toBe(false)
  })
})

describe('battle', () => {
  it('records hits, misses, and sinking', () => {
    let s = setup()
    let r = applyBattleMove(s, 0, { type: 'fire', cell: 40 }) // destroyer
    if (!r.ok) throw new Error(r.error)
    expect(r.state.history.at(-1)).toMatchObject({ hit: true })
    s = r.state
    r = applyBattleMove(s, 1, { type: 'fire', cell: 99 }) // miss
    if (!r.ok) throw new Error(r.error)
    expect(r.state.history.at(-1)).toMatchObject({ hit: false })
    s = r.state
    r = applyBattleMove(s, 0, { type: 'fire', cell: 41 })
    if (!r.ok) throw new Error(r.error)
    expect(r.state.history.at(-1)).toMatchObject({ hit: true, sunk: 'Destroyer' })
    expect(shipsLeft(r.state, 1)).toBe(4)
  })
  it('rejects repeat shots', () => {
    let s = setup()
    let r = applyBattleMove(s, 0, { type: 'fire', cell: 5 })
    if (!r.ok) throw new Error(r.error)
    r = applyBattleMove(r.state, 1, { type: 'fire', cell: 5 })
    if (!r.ok) throw new Error(r.error)
    expect(applyBattleMove(r.state, 0, { type: 'fire', cell: 5 })).toMatchObject({ ok: false })
  })
  it('sinking every ship wins', () => {
    let s = setup()
    const targets = rowsFleet.flatMap((ship) => ship.cells)
    let miss = 99
    for (const cell of targets) {
      let r = applyBattleMove(s, 0, { type: 'fire', cell })
      if (!r.ok) throw new Error(r.error)
      s = r.state
      if (s.status === 'finished') break
      r = applyBattleMove(s, 1, { type: 'fire', cell: miss-- })
      if (!r.ok) throw new Error(r.error)
      s = r.state
    }
    expect(s.status).toBe('finished')
    expect(s.winner).toBe(0)
    expect(s.endReason).toBe('sunk')
  })
})
