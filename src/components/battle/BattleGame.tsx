import { useState } from 'react'
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import {
  FLEET,
  GRID,
  fleetError,
  isSunk,
  randomFleet,
  shipCells,
  shipsLeft,
  type BattleMove,
  type BattleRecord,
  type BattleState,
  type PlayerIndex,
  type Ship,
} from '../../games/battle/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: BattleMove) => Promise<void>
  onRematch: () => void
}

const LETTERS = 'ABCDEFGHIJ'
export const coord = (i: number) => `${LETTERS[i % GRID]}${Math.floor(i / GRID) + 1}`

const SEA = '#CFE6F2'
const SHIP = '#6B7A8C'
const HIT = '#D9412B'
const SUNK = '#7A1E12'

interface CellLook {
  ship?: boolean
  hit?: boolean
  miss?: boolean
  sunk?: boolean
  aim?: boolean
  selected?: boolean
}

function Grid({
  size,
  look,
  onPress,
  labels = true,
}: {
  size: number
  look: (i: number) => CellLook
  onPress?: (i: number) => void
  labels?: boolean
}) {
  const label = labels ? size * 0.55 : 0
  return (
    <View>
      {labels && (
        <View style={{ flexDirection: 'row', marginLeft: label }}>
          {LETTERS.split('').map((l) => (
            <Text key={l} style={[styles.axis, { width: size }]}>
              {l}
            </Text>
          ))}
        </View>
      )}
      {[...Array(GRID).keys()].map((r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {labels && <Text style={[styles.axis, { width: label, lineHeight: size }]}>{r + 1}</Text>}
          {[...Array(GRID).keys()].map((c) => {
            const i = r * GRID + c
            const l = look(i)
            return (
              <Pressable
                key={c}
                disabled={!onPress}
                onPress={() => onPress?.(i)}
                accessibilityLabel={`cell ${coord(i)}`}
                style={[
                  styles.cell,
                  { width: size, height: size },
                  l.ship && { backgroundColor: SHIP },
                  l.selected && { backgroundColor: colors.accent },
                  l.sunk && { backgroundColor: SUNK },
                  l.aim && styles.aim,
                ]}
              >
                {l.hit && <Text style={[styles.mark, { fontSize: size * 0.6, color: l.sunk ? '#FFB4A8' : HIT }]}>✕</Text>}
                {l.miss && <View style={[styles.miss, { width: size * 0.25, height: size * 0.25 }]} />}
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

export default function BattleGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as BattleState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const enemy: PlayerIndex = actor === 0 ? 1 : 0
  const isLocal = me === null
  const myTurn = state.status === 'active' && state.turn === actor

  const [revealed, setRevealed] = useState(!isLocal || state.status !== 'active')
  const [draft, setDraft] = useState<Ship[]>(() => randomFleet())
  const [picked, setPicked] = useState<number | null>(null)
  const [aim, setAim] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)

  const { width } = useWindowDimensions()
  const big = Math.floor((Math.min(width, 520) - 50) / (GRID + 0.55))
  const small = Math.floor(big * 0.55)

  async function send(move: BattleMove) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const lastShot = [...state.history].reverse().find((h) => h.type === 'fire')
  const values = ([0, 1] as PlayerIndex[]).map((p) =>
    state.phase === 'setup' ? (state.fleets[p] ? 'Fleet ready' : 'Placing…') : `${shipsLeft(state, p)} ships afloat`,
  )
  const bar = (
    <PlayerBar
      names={names}
      me={me}
      turn={state.turn}
      active={state.status === 'active'}
      markers={[<Text key={0}>⚓</Text>, <Text key={1}>⚓</Text>]}
      values={values}
    />
  )

  // ----- pass-and-play handoff (fleets are secret) -----
  if (!revealed) {
    return (
      <View style={styles.handoff}>
        <Text style={styles.handoffTitle}>{names[state.turn]}'s turn</Text>
        <Text style={styles.handoffSub}>
          Pass the phone to {names[state.turn]}.{'\n'}No peeking at their fleet!
        </Text>
        {lastShot && <Text style={styles.handoffSub}>{describeShot(lastShot, names)}</Text>}
        <View style={{ flexDirection: 'row', width: 220 }}>
          <GameButton label="I'm ready" primary onPress={() => setRevealed(true)} />
        </View>
      </View>
    )
  }

  // ----- fleet setup -----
  if (state.phase === 'setup' && myTurn && !state.fleets[actor]) {
    const owner = new Map<number, number>()
    draft.forEach((s, k) => s.cells.forEach((c) => owner.set(c, k)))

    function tapCell(i: number) {
      setError(null)
      const k = owner.get(i)
      if (k !== undefined) return setPicked(picked === k ? null : k)
      if (picked === null) return
      const ship = draft[picked]
      const vertical = ship.cells.length > 1 && ship.cells[1] - ship.cells[0] === GRID
      moveShip(picked, i, vertical)
    }

    function moveShip(k: number, start: number, vertical: boolean) {
      const cells = shipCells(start, draft[k].size, vertical)
      const next = draft.map((s, j) => (j === k && cells ? { ...s, cells } : s))
      if (!cells || fleetError(next)) return setError("That doesn't fit there.")
      setDraft(next)
    }

    function rotate() {
      if (picked === null) return
      const ship = draft[picked]
      const vertical = ship.cells[1] - ship.cells[0] === GRID
      moveShip(picked, ship.cells[0], !vertical)
    }

    return (
      <View style={gameStyles.container}>
        {bar}
        <Text style={styles.heading}>Place your fleet</Text>
        <Text style={gameStyles.message}>
          {error ?? (picked === null ? 'Tap a ship to pick it up, or Shuffle.' : `Tap a square to move your ${FLEET[picked].name}, or Rotate.`)}
        </Text>
        <Grid size={big} look={(i) => ({ ship: owner.has(i), selected: owner.get(i) === picked && picked !== null })} onPress={tapCell} />
        <Text style={styles.legend}>{FLEET.map((f) => `${f.name} ${f.size}`).join(' · ')}</Text>
        <View style={gameStyles.actions}>
          <GameButton label="Shuffle" onPress={() => { setDraft(randomFleet()); setPicked(null) }} />
          <GameButton label="Rotate" disabled={picked === null} onPress={rotate} />
          <GameButton label={busy ? '…' : 'Ready!'} primary disabled={busy} onPress={() => send({ type: 'place', ships: draft })} />
        </View>
      </View>
    )
  }

  const myFleet = state.fleets[actor]
  const enemyFleet = state.fleets[enemy]
  const myShots = state.shots[actor]
  const theirShots = state.shots[enemy]
  const finished = state.status === 'finished'

  // Their waters: my shots; sunk ships revealed (and everything at game end).
  const targetLook = (i: number): CellLook => {
    const ship = enemyFleet?.find((s) => s.cells.includes(i))
    const shot = myShots.includes(i)
    const sunk = !!ship && isSunk(ship, myShots)
    return { hit: shot && !!ship, miss: shot && !ship, sunk, ship: finished && !!ship, aim: aim === i }
  }
  const homeLook = (i: number): CellLook => {
    const ship = myFleet?.find((s) => s.cells.includes(i))
    const shot = theirShots.includes(i)
    return { ship: !!ship, hit: shot && !!ship, miss: shot && !ship, sunk: !!ship && isSunk(ship, theirShots) }
  }

  let message: string
  if (finished) {
    message =
      state.endReason === 'resigned'
        ? `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
        : `${names[state.winner!]} sank the whole fleet and wins!`
  } else if (error) message = error
  else if (state.phase === 'setup') message = `Waiting for ${names[state.turn]} to place their fleet…`
  else if (!myTurn) message = `Waiting for ${names[state.turn]} to fire…`
  else if (aim !== null) message = `Aiming at ${coord(aim)} — tap Fire!`
  else message = 'Tap a square in their waters to aim.'

  return (
    <View style={gameStyles.container}>
      {bar}
      <Text style={gameStyles.status} numberOfLines={2}>
        {lastShot ? describeShot(lastShot, names) : state.phase === 'battle' ? `${names[state.turn]} fires first` : ' '}
      </Text>

      {state.phase === 'battle' && (
        <>
          <Text style={styles.heading}>Their waters</Text>
          <Grid
            size={big}
            look={targetLook}
            onPress={
              myTurn && !busy
                ? (i) => {
                    setError(null)
                    setArmed(false)
                    if (myShots.includes(i)) return setError('You already fired there.')
                    setAim(i)
                  }
                : undefined
            }
          />
        </>
      )}

      <Text style={[gameStyles.message, error && gameStyles.error, finished && gameStyles.finished]}>{message}</Text>

      {finished ? (
        <View style={gameStyles.actions}>
          <GameButton label="Rematch" primary onPress={onRematch} />
        </View>
      ) : (
        myTurn &&
        state.phase === 'battle' && (
          <View style={gameStyles.actions}>
            <GameButton label={busy ? '…' : 'Fire!'} primary disabled={aim === null || busy} onPress={() => aim !== null && send({ type: 'fire', cell: aim })} />
          </View>
        )
      )}

      {myFleet && (
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={styles.subheading}>Your fleet</Text>
          <Grid size={state.phase === 'battle' ? small : big} look={homeLook} labels={state.phase !== 'battle'} />
        </View>
      )}

      {!finished && (
        <View style={[gameStyles.footer, { justifyContent: 'flex-end' }]}>
          <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />
        </View>
      )}
    </View>
  )
}

function describeShot(shot: BattleRecord, names: string[]): string {
  const who = names[shot.player]
  const where = coord(shot.cell!)
  if (!shot.hit) return `${who} fired at ${where} — miss.`
  if (shot.sunk) return `${who} fired at ${where} — hit! Sank the ${shot.sunk}!`
  return `${who} fired at ${where} — hit!`
}

const styles = StyleSheet.create({
  cell: { backgroundColor: SEA, borderWidth: 0.5, borderColor: '#9CC4DA', alignItems: 'center', justifyContent: 'center' },
  aim: { borderWidth: 3, borderColor: '#F2B705' },
  mark: { fontWeight: '900' },
  miss: { borderRadius: 99, backgroundColor: '#FFFFFF' },
  axis: { textAlign: 'center', color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  heading: { fontSize: 16, fontWeight: '800', color: colors.text, alignSelf: 'flex-start' },
  subheading: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  legend: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
  handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  handoffTitle: { fontSize: 28, fontWeight: '800', color: colors.text },
  handoffSub: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
})
