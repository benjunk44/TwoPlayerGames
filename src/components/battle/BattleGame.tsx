import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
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
import { playSound, preloadSounds } from '../../lib/sounds'
import GameOverSummary from '../GameOverSummary'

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

const OUTLINE = '#17212C'
// Number of shots on screen the last time each game was shown here, to announce new ones once.
const seenShots = new Map<string, number>()

/** Which sides of cell `i` are on the outside of its ship. */
function shipEdges(fleet: Ship[] | null | undefined, i: number): Edges | undefined {
  const ship = fleet?.find((s) => s.cells.includes(i))
  if (!ship) return undefined
  const r = Math.floor(i / GRID)
  const c = i % GRID
  const same = (rr: number, cc: number) => rr >= 0 && rr < GRID && cc >= 0 && cc < GRID && ship.cells.includes(rr * GRID + cc)
  return { t: !same(r - 1, c), r: !same(r, c + 1), b: !same(r + 1, c), l: !same(r, c - 1) }
}

function outlineStyle(e: Edges, color: string) {
  const inner = 'rgba(255,255,255,0.18)'
  return {
    borderTopWidth: e.t ? 2.5 : 0.5,
    borderRightWidth: e.r ? 2.5 : 0.5,
    borderBottomWidth: e.b ? 2.5 : 0.5,
    borderLeftWidth: e.l ? 2.5 : 0.5,
    borderTopColor: e.t ? color : inner,
    borderRightColor: e.r ? color : inner,
    borderBottomColor: e.b ? color : inner,
    borderLeftColor: e.l ? color : inner,
  }
}

interface Edges {
  t: boolean
  r: boolean
  b: boolean
  l: boolean
}

interface CellLook {
  edges?: Edges // outline sides for a ship cell (where the neighbour isn't part of the same ship)
  ship?: boolean
  hit?: boolean
  miss?: boolean
  sunk?: boolean
  aim?: boolean
  selected?: boolean
  last?: boolean // most recent shot on this grid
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
                  l.edges && outlineStyle(l.edges, l.sunk ? '#2A0703' : OUTLINE),
                  l.last && styles.lastShot,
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
  const setup = state.status === 'active' && state.phase === 'setup'
  // Fleets are placed at the same time. In pass-and-play, whoever hasn't placed yet goes next.
  const actor: PlayerIndex = me ?? (setup ? (state.fleets[0] ? 1 : 0) : state.turn)
  const enemy: PlayerIndex = actor === 0 ? 1 : 0
  const isLocal = me === null
  const myTurn = state.status === 'active' && (setup ? !state.fleets[actor] : state.turn === actor)

  const [revealed, setRevealed] = useState(!isLocal || state.status !== 'active')
  const [draft, setDraft] = useState<Ship[]>(() => randomFleet())
  const [picked, setPicked] = useState<number | null>(null)
  // Callie's perk: ships she has split into single squares, and the square she's moving.
  const [split, setSplit] = useState<Set<number>>(() => new Set())
  const [pickedCell, setPickedCell] = useState<number | null>(null)
  const isCallie = /^cal/i.test((names[actor] ?? '').trim())
  const [aim, setAim] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)

  // Announce (and play a sound for) the newest shot if it arrived since this game was last on screen.
  const shots = state.history.filter((h) => h.type === 'fire')
  const [shotPopup, setShotPopup] = useState<BattleRecord | null>(() => {
    const prev = seenShots.get(game.id)
    return prev !== undefined && shots.length > prev ? shots[shots.length - 1] : null
  })
  useEffect(() => {
    seenShots.set(game.id, shots.length)
    preloadSounds(['miss', 'hit', 'sunk'])
    if (!shotPopup) return
    playSound(shotPopup.sunk ? 'sunk' : shotPopup.hit ? 'hit' : 'miss')
    const t = setTimeout(() => setShotPopup(null), 1500)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const popup = shotPopup && (
    <Modal visible transparent animationType="fade" onRequestClose={() => setShotPopup(null)}>
      <Pressable style={styles.popupBackdrop} onPress={() => setShotPopup(null)}>
        <View style={[styles.popup, shotPopup.sunk ? styles.popupSunk : shotPopup.hit ? styles.popupHit : styles.popupMiss]}>
          <Text style={styles.popupIcon}>{shotPopup.sunk ? '💥🚢' : shotPopup.hit ? '💥' : '💦'}</Text>
          <Text style={styles.popupText}>{announce(shotPopup, names, isLocal ? null : actor)}</Text>
        </View>
      </Pressable>
    </Modal>
  )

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
      turn={setup ? actor : state.turn}
      active={state.status === 'active' && !(setup && !isLocal && !myTurn)}
      markers={[<Text key={0}>⚓</Text>, <Text key={1}>⚓</Text>]}
      values={values}
    />
  )

  // ----- pass-and-play handoff (fleets are secret) -----
  if (!revealed) {
    return (
      <View style={styles.handoff}>
        <Text style={styles.handoffTitle}>{names[actor]}'s turn</Text>
        <Text style={styles.handoffSub}>
          Pass the phone to {names[actor]}.{'\n'}No peeking at their fleet!
        </Text>
        {lastShot && <Text style={styles.handoffSub}>{describeShot(lastShot, names)}</Text>}
        <View style={{ flexDirection: 'row', width: 220 }}>
          <GameButton label="I'm ready" primary onPress={() => setRevealed(true)} />
        </View>
        {popup}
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
      if (k !== undefined && split.has(k)) {
        // A split ship: pick up just this square.
        const same = pickedCell === i
        setPicked(same ? null : k)
        setPickedCell(same ? null : i)
        return
      }
      if (k !== undefined) {
        setPickedCell(null)
        return setPicked(picked === k ? null : k)
      }
      if (picked === null) return
      if (split.has(picked)) {
        if (pickedCell === null) return
        const next = draft.map((s, j) => (j === picked ? { ...s, cells: s.cells.map((c) => (c === pickedCell ? i : c)) } : s))
        if (fleetError(next, true)) return setError("That doesn't fit there.")
        setDraft(next)
        setPickedCell(i)
        return
      }
      const ship = draft[picked]
      const vertical = ship.cells.length > 1 && ship.cells[1] - ship.cells[0] === GRID
      moveShip(picked, i, vertical)
    }

    function moveShip(k: number, start: number, vertical: boolean) {
      const cells = shipCells(start, draft[k].size, vertical)
      const next = draft.map((s, j) => (j === k && cells ? { ...s, cells } : s))
      if (!cells || fleetError(next, split.size > 0)) return setError("That doesn't fit there.")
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
        {!isLocal && (
          <Text style={gameStyles.message}>
            {state.fleets[enemy] ? `${names[enemy]} is ready and waiting.` : `${names[enemy]} is placing theirs at the same time.`}
          </Text>
        )}
        <Text style={gameStyles.message}>
          {error ??
            (picked === null
              ? `Tap a ship to pick it up, or Shuffle.${isCallie ? ' ✂️ Callie can split ships into single squares!' : ''}`
              : split.has(picked)
                ? `Tap anywhere to move this square of your ${FLEET[picked].name}.`
                : `Tap a square to move your ${FLEET[picked].name}, or Rotate.${isCallie ? ' Or ✂️ Split it.' : ''}`)}
        </Text>
        <Grid
          size={big}
          look={(i) => ({
            ship: owner.has(i),
            selected: picked !== null && (split.has(picked) ? i === pickedCell : owner.get(i) === picked),
            edges: shipEdges(draft, i),
          })}
          onPress={tapCell}
        />
        <Text style={styles.legend}>{FLEET.map((f) => `${f.name} ${f.size}`).join(' · ')}</Text>
        <View style={gameStyles.actions}>
          <GameButton label="Shuffle" onPress={() => { setDraft(randomFleet()); setPicked(null); setPickedCell(null); setSplit(new Set()) }} />
          {isCallie && picked !== null && !split.has(picked) ? (
            <GameButton label="✂️ Split" onPress={() => { setSplit(new Set([...split, picked])); setPickedCell(null) }} />
          ) : (
            <GameButton label="Rotate" disabled={picked === null || split.has(picked)} onPress={rotate} />
          )}
          <GameButton
            label={busy ? '…' : 'Ready!'}
            primary
            disabled={busy}
            onPress={() => send({ type: 'place', ships: draft, ...(split.size ? { loose: true } : {}) })}
          />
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
    const shown = sunk || (finished && !!ship)
    return { hit: shot && !!ship, miss: shot && !ship, sunk, ship: finished && !!ship, aim: aim === i, last: myShots[myShots.length - 1] === i, edges: shown ? shipEdges(enemyFleet, i) : undefined }
  }
  const homeLook = (i: number): CellLook => {
    const ship = myFleet?.find((s) => s.cells.includes(i))
    const shot = theirShots.includes(i)
    return { ship: !!ship, hit: shot && !!ship, miss: shot && !ship, sunk: !!ship && isSunk(ship, theirShots), last: theirShots[theirShots.length - 1] === i, edges: shipEdges(myFleet, i) }
  }

  let message: string
  if (finished) {
    message =
      state.endReason === 'resigned'
        ? `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
        : `${names[state.winner!]} sank the whole fleet and wins!`
  } else if (error) message = error
  else if (state.phase === 'setup') message = `Your fleet is ready. Waiting for ${names[enemy]} to place theirs…`
  else if (!myTurn) message = `Waiting for ${names[state.turn]} to fire…`
  else if (aim !== null) message = `Aiming at ${coord(aim)} — tap Fire!`
  else message = 'Tap a square in their waters to aim.'

  return (
    <View style={gameStyles.container}>
      {bar}
      <Text style={gameStyles.status} numberOfLines={2}>
        {lastShot ? describeShot(lastShot, names) : `${names[state.turn]} fires first (coin flip)`}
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

      <View style={gameStyles.footer}>
        <View />
        {!finished && <ResignLink armed={armed} onPress={() => (armed ? send({ type: 'resign' }) : setArmed(true))} />}
      </View>
      {popup}
      <GameOverSummary
        gameId={game.id}
        show={finished}
        title={message}
        columns={names}
        rows={battleSummary(state)}
        onRematch={onRematch}
      />
    </View>
  )
}

function battleSummary(state: BattleState) {
  const stats = ([0, 1] as PlayerIndex[]).map((p) => {
    const enemy = state.fleets[p === 0 ? 1 : 0] ?? []
    const shots = state.shots[p]
    const hits = shots.filter((c) => enemy.some((s) => s.cells.includes(c))).length
    return { shots: shots.length, hits, accuracy: shots.length ? `${Math.round((hits / shots.length) * 100)}%` : '—', afloat: shipsLeft(state, p) }
  })
  return [
    { label: 'Shots fired', values: stats.map((x) => x.shots) },
    { label: 'Hits', values: stats.map((x) => x.hits) },
    { label: 'Accuracy', values: stats.map((x) => x.accuracy) },
    { label: 'Ships afloat', values: stats.map((x) => x.afloat) },
  ]
}

/** "Callie targeted E8 — miss!" / "You targeted E5 — hit! You sank their Cruiser!" */
function announce(shot: BattleRecord, names: string[], me: PlayerIndex | null): string {
  const mine = me !== null && shot.player === me
  const who = mine ? 'You' : names[shot.player]
  const result = !shot.hit ? 'miss!' : 'hit!'
  let text = `${who} targeted ${coord(shot.cell!)} — ${result}`
  if (shot.sunk) {
    if (me === null) text += ` ${names[shot.player]} sank the ${shot.sunk}!`
    else text += mine ? ` You sank their ${shot.sunk}!` : ` They sank your ${shot.sunk}!`
  }
  return text
}

function describeShot(shot: BattleRecord, names: string[]): string {
  const who = names[shot.player]
  const where = coord(shot.cell!)
  if (!shot.hit) return `${who} fired at ${where} — miss.`
  if (shot.sunk) return `${who} fired at ${where} — hit! Sank the ${shot.sunk}!`
  return `${who} fired at ${where} — hit!`
}

const styles = StyleSheet.create({
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  popup: { borderRadius: 20, paddingVertical: 22, paddingHorizontal: 26, alignItems: 'center', gap: 6, maxWidth: 340, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, elevation: 10 },
  popupMiss: { backgroundColor: '#1B6A8A' },
  popupHit: { backgroundColor: '#C0392B' },
  popupSunk: { backgroundColor: '#5B1209' },
  popupIcon: { fontSize: 34 },
  popupText: { color: '#fff', fontSize: 20, fontWeight: '800', textAlign: 'center' },
  cell: { backgroundColor: SEA, borderWidth: 0.5, borderColor: '#9CC4DA', alignItems: 'center', justifyContent: 'center' },
  aim: { borderWidth: 3, borderColor: '#F2B705' },
  lastShot: { borderWidth: 3, borderColor: '#FFC107' },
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
