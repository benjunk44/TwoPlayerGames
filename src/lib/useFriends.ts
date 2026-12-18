import { useEffect, useMemo, useState } from 'react'
import { GAME_KINDS, type GameKind, type PlayerIndex } from '../games'
import { colorOf, type GoState } from '../games/go/engine'
import { useAuth } from './AuthContext'
import type { Game } from './games'
import { getProfileNames, subscribeFriendUids } from './social'

export interface Record3 {
  played: number
  wins: number
  losses: number
  ties: number
}

export interface Friend {
  uid: string
  name: string
  byGame: Partial<Record<GameKind, Record3>>
  total: Record3
  lastPlayed: number
}

export const SCORING_KINDS: GameKind[] = ['word', 'rummy', 'highland', 'go', 'caljo']
/** Games where the lowest score is best. */
export const LOW_SCORE_KINDS: GameKind[] = ['caljo']

/** Your score in a finished game, for scoring games. */
export function myScore(game: Game, me: PlayerIndex): number | null {
  const s = game.state as unknown as Record<string, unknown>
  switch (game.kind) {
    case 'word':
      return (s.scores as number[])[me]
    case 'rummy':
    case 'highland':
    case 'caljo':
      return (s.totals as number[])[me]
    case 'go': {
      const g = game.state as GoState
      if (!g.final) return null
      return colorOf(g, me) === 0 ? g.final.black : g.final.white
    }
    default:
      return null
  }
}

const empty = (): Record3 => ({ played: 0, wins: 0, losses: 0, ties: 0 })

/**
 * Friends = people you've added by friend code + anyone you've played online.
 * Stats come from finished online games.
 */
export function useFriends(games: Game[]): {
  friends: Friend[]
  highScores: Partial<Record<GameKind, { score: number; vs: string; at: number }>>
} {
  const { user } = useAuth()
  const [codeFriends, setCodeFriends] = useState<string[]>([])
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!user) return
    try {
      return subscribeFriendUids(user.uid, setCodeFriends, () => setCodeFriends([]))
    } catch {
      return
    }
  }, [user])

  const online = useMemo(() => games.filter((g) => g.mode === 'online' && g.playerUids.length === 2), [games])

  // Look up names for code-friends we haven't played yet.
  useEffect(() => {
    const unknown = codeFriends.filter((uid) => !names[uid] && !online.some((g) => g.playerUids.includes(uid)))
    if (unknown.length === 0) return
    getProfileNames(unknown)
      .then((found) => setNames((n) => ({ ...n, ...found })))
      .catch(() => {})
  }, [codeFriends, online]) // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const map = new Map<string, Friend>()
    const friend = (uid: string, name?: string) => {
      let f = map.get(uid)
      if (!f) {
        f = { uid, name: name || names[uid] || 'Friend', byGame: {}, total: empty(), lastPlayed: 0 }
        map.set(uid, f)
      } else if (name) f.name = name
      return f
    }
    const highScores: Partial<Record<GameKind, { score: number; vs: string; at: number }>> = {}

    for (const g of [...online].sort((a, b) => a.updatedAt - b.updatedAt)) {
      const me = g.playerUids.indexOf(user?.uid ?? '') as PlayerIndex | -1
      if (me === -1) continue
      const them = (me === 0 ? 1 : 0) as PlayerIndex
      const f = friend(g.playerUids[them], g.playerNames[them] ?? undefined)
      f.lastPlayed = Math.max(f.lastPlayed, g.updatedAt)
      if (g.status !== 'finished') continue
      const rec = (f.byGame[g.kind] ??= empty())
      const winner = g.state.winner
      for (const r of [rec, f.total]) {
        r.played++
        if (winner === null) r.ties++
        else if (winner === me) r.wins++
        else r.losses++
      }
      const score = myScore(g, me)
      const low = LOW_SCORE_KINDS.includes(g.kind)
      // A quick (one-round) Caljo game isn't comparable with a full game to 100.
      const counts = !(g.kind === 'caljo' && (g.state as { quick?: boolean }).quick) && g.state.winner === me
      const best = highScores[g.kind]
      if (score !== null && (g.kind !== 'caljo' || counts) && (best === undefined || (low ? score < best.score : score > best.score))) {
        highScores[g.kind] = { score, vs: f.name, at: g.updatedAt }
      }
    }
    for (const uid of codeFriends) friend(uid)
    const friends = [...map.values()].sort((a, b) => b.lastPlayed - a.lastPlayed || a.name.localeCompare(b.name))
    return { friends, highScores }
  }, [online, codeFriends, names, user])
}

export { GAME_KINDS }
