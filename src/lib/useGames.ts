import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { fetchOnlineGame, isLocalId, subscribeMyOnlineGames, subscribeOnlineGame, type Game } from './games'
import { getLocalGame, listLocalGames, subscribeLocal } from './localGames'

export function useGame(id: string): {
  game: Game | null
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
} {
  const [game, setGame] = useState<Game | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [connection, setConnection] = useState(0) // bumping this reconnects the live listener
  const loadedId = useRef<string | null>(null)

  useEffect(() => {
    // Only show the loading state when opening a game -- not when reconnecting, which would
    // reset the board (and any tiles placed but not yet played).
    if (loadedId.current !== id) setLoading(true)
    loadedId.current = id
    if (isLocalId(id)) {
      const refresh = () =>
        getLocalGame(id).then((g) => {
          setGame(g)
          setLoading(false)
        })
      refresh()
      return subscribeLocal(refresh)
    }
    try {
      return subscribeOnlineGame(
        id,
        (g) => {
          setGame(g)
          setLoading(false)
        },
        (e) => {
          setError(e.message)
          setLoading(false)
        },
      )
    } catch (e) {
      setError((e as Error).message)
      setLoading(false)
    }
  }, [id, connection])

  /** Fetch the latest copy from the server and reconnect the live listener. */
  const refresh = useCallback(async () => {
    if (isLocalId(id)) {
      setGame(await getLocalGame(id))
      return
    }
    const fresh = await fetchOnlineGame(id)
    setGame((current) => (fresh && current && fresh.version < current.version ? current : fresh))
    setError(null)
    setConnection((n) => n + 1)
  }, [id])

  return { game, loading, error, refresh }
}

/** All of this user's games: online ones (if signed in) plus pass-and-play ones on this phone. */
export function useMyGames(): { games: Game[]; error: string | null } {
  const { user } = useAuth()
  const [online, setOnline] = useState<Game[]>([])
  const [local, setLocal] = useState<Game[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const refresh = () => listLocalGames().then(setLocal)
    refresh()
    return subscribeLocal(refresh)
  }, [])

  useEffect(() => {
    if (!user) {
      setOnline([])
      return
    }
    return subscribeMyOnlineGames(user.uid, setOnline, (e) => setError(e.message))
  }, [user])

  const games = [...online, ...local].sort((a, b) => b.updatedAt - a.updatedAt)
  return { games, error }
}
