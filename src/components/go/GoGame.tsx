import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { router } from 'expo-router'
import {
  BLACK,
  KOMI,
  WHITE,
  colorOf,
  groupAt,
  playerOf,
  scorePosition,
  tryPlace,
  type GoMove,
  type GoRecord,
  type GoState,
  type PlayerIndex,
} from '../../games/go/engine'
import type { Game } from '../../lib/games'
import { colors } from '../../lib/theme'
import { GameButton, PlayerBar, ResignLink, gameStyles } from '../PlayerBar'
import GoBoard, { STONE } from './GoBoard'

interface Props {
  game: Game
  me: PlayerIndex | null
  onMove: (move: GoMove) => Promise<void>
  onRematch: () => void
}

const COLOR_NAME = ['Black', 'White'] as const

export default function GoGame({ game, me, onMove, onRematch }: Props) {
  const state = game.state as GoState
  const names = [game.playerNames[0], game.playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const myTurn = state.status === 'active' && state.turn === actor
  const myColor = colorOf(state, actor)

  const [preview, setPreview] = useState<number | null>(null)
  const [dead, setDead] = useState<Set<number>>(() => new Set(state.proposal?.dead ?? []))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [armed, setArmed] = useState<'pass' | 'resign' | null>(null)

  const { width } = useWindowDimensions()
  const boardWidth = Math.min(width, 520) - 24

  const scoring = state.phase === 'scoring' && state.status === 'active'
  const reviewing = scoring && !!state.proposal && state.proposal.by !== actor // opponent proposed; I accept or resume
  const shownDead = reviewing ? new Set(state.proposal!.dead) : dead
  const score = useMemo(
    () => (scoring || state.status === 'finished' ? scorePosition(state, [...shownDead]) : null),
    [scoring, state, shownDead],
  )
  const lastPlace = [...state.history].reverse().find((h) => h.type === 'place')
  const lastEvent = state.history[state.history.length - 1]

  async function send(move: GoMove) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function tap(i: number) {
    if (!myTurn || busy) return
    setArmed(null)
    setError(null)
    if (scoring) {
      if (reviewing || state.board[i] === null) return
      // Toggle the whole group as dead/alive.
      const group = groupAt(state.board, state.size, i).stones
      const next = new Set(dead)
      const marking = !next.has(i)
      group.forEach((s) => (marking ? next.add(s) : next.delete(s)))
      setDead(next)
      return
    }
    if (preview === i) return place(i)
    const r = tryPlace(state, i, myColor)
    if (!r.ok) return setError(r.error)
    setPreview(i)
  }

  function place(i: number) {
    setPreview(null)
    void send({ type: 'place', point: i })
  }

  const blackPlayer = playerOf(state, BLACK)
  const markers = ([0, 1] as PlayerIndex[]).map((p) => {
    const c = colorOf(state, p)
    return <View key={p} style={[styles.dot, { backgroundColor: STONE[c] }, c === WHITE && styles.whiteDot]} />
  })
  const values = ([0, 1] as PlayerIndex[]).map((p) => COLOR_NAME[colorOf(state, p)])
  const subs = ([0, 1] as PlayerIndex[]).map((p) => {
    const n = state.captures[colorOf(state, p)]
    return `${n} stone${n === 1 ? '' : 's'} captured`
  })

  let message: string
  if (state.status === 'finished') {
    if (state.endReason === 'resigned') message = `${names[state.winner === 0 ? 1 : 0]} resigned — ${names[state.winner!]} wins!`
    else {
      const f = state.final!
      const margin = Math.abs(f.black - f.white)
      message = `Black ${f.black} – White ${f.white}. ${names[state.winner!]} wins by ${margin}!`
    }
  } else if (error) message = error
  else if (scoring) {
    const tally = score ? `Black ${score.black} – White ${score.white} (incl. ${KOMI} komi)` : ''
    if (!myTurn) message = `Waiting for ${names[state.turn]} to check the score… ${tally}`
    else if (reviewing) message = `${names[state.proposal!.by]} proposes: ${tally}. Faded stones are counted as dead.`
    else message = `Both passed. Tap groups that are dead (can't avoid capture), then propose. ${tally}`
  } else if (!myTurn) message = `Waiting for ${names[state.turn]}…`
  else if (preview !== null) message = 'Tap again (or Place) to confirm.'
  else message = `${me === null ? names[state.turn] + ' (' + COLOR_NAME[myColor] + '): ' : 'Your move: '}tap a point.`

  return (
    <View style={gameStyles.container}>
      <PlayerBar names={names} me={me} turn={state.turn} active={state.status === 'active'} markers={markers} values={values} subs={subs} />
      <Text style={gameStyles.status} numberOfLines={1}>
        {lastEvent ? describe(lastEvent, names, state) : `${names[blackPlayer]} plays Black and goes first`}
      </Text>

      <GoBoard
        size={state.size}
        board={state.board}
        width={boardWidth}
        onPress={tap}
        marks={(i) => ({
          ghost: preview === i ? myColor : undefined,
          dead: shownDead.has(i),
          territory: score ? score.territory[i] : undefined,
          last: lastPlace?.point === i,
        })}
      />

      <Text style={[gameStyles.message, error && gameStyles.error, state.status === 'finished' && gameStyles.finished]}>{message}</Text>

      {state.status === 'finished' ? (
        <View style={gameStyles.actions}>
          <GameButton label="Rematch" primary onPress={onRematch} />
        </View>
      ) : scoring ? (
        myTurn && (
          <View style={gameStyles.actions}>
            <GameButton label="Resume play" disabled={busy} onPress={() => send({ type: 'resume' })} />
            {reviewing ? (
              <GameButton label="Accept score" primary disabled={busy} onPress={() => send({ type: 'accept' })} />
            ) : (
              <GameButton label="Propose score" primary disabled={busy} onPress={() => send({ type: 'propose', dead: [...dead] })} />
            )}
          </View>
        )
      ) : (
        <View style={gameStyles.actions}>
          <GameButton
            label={armed === 'pass' ? 'Sure?' : 'Pass'}
            disabled={!myTurn || busy}
            onPress={() => (armed === 'pass' ? send({ type: 'pass' }) : setArmed('pass'))}
          />
          <GameButton label={busy ? '…' : 'Place'} primary disabled={!myTurn || busy || preview === null} onPress={() => preview !== null && place(preview)} />
        </View>
      )}

      <View style={gameStyles.footer}>
        <Pressable onPress={() => router.push('/rules/go')}>
          <Text style={gameStyles.link}>How to play</Text>
        </Pressable>
        {state.status === 'active' && (
          <ResignLink armed={armed === 'resign'} onPress={() => (armed === 'resign' ? send({ type: 'resign' }) : setArmed('resign'))} />
        )}
      </View>
    </View>
  )
}

function describe(h: GoRecord, names: string[], state: GoState): string {
  const who = `${names[h.player]} (${COLOR_NAME[colorOf(state, h.player)]})`
  switch (h.type) {
    case 'place':
      return h.captured ? `${who} played and captured ${h.captured} stone${h.captured === 1 ? '' : 's'}` : `${who} played`
    case 'pass':
      return `${who} passed`
    case 'propose':
      return `${who} proposed a final score`
    case 'accept':
      return `${who} accepted the score`
    case 'resume':
      return `${who} resumed play`
    case 'resign':
      return `${who} resigned`
  }
}

const styles = StyleSheet.create({
  dot: { width: 12, height: 12, borderRadius: 6 },
  whiteDot: { borderWidth: 1, borderColor: colors.border },
})
