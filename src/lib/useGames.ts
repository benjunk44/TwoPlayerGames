import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { fetchOnlineGame, isLocalId, subscribeMyOnlineGames, subscribeOnlineGame, type Game } from './games'
import { getLocalGame, listLocalGames, subscribeLocal } from './localGames'
import { reconnectOnResume, resetConnection, withTimeout } from './connection'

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
    // Restart the live connection, then read straight from the server (give up after 6 s).
    await withTimeout(resetConnection(), 4000).catch(() => {})
    const fresh = await withTimeout(fetchOnlineGame(id), 6000)
    setGame((current) => (fresh && current && fresh.version < current.version ? current : fresh))
    setError(null)
    setConnection((n) => n + 1)
  }, [id])

  return { game, loading, error, refresh }
}

/** All of this user's games: online ones (if signed in) plus pass-and-play ones on this phone. */
export function useMyGames(): { games: Game[]; error: string | null; onlineLoaded: boolean } {
  return useContext(MyGamesContext)
}

const MyGamesContext = createContext<{ games: Game[]; error: string | null; onlineLoaded: boolean }>({
  games: [],
  error: null,
  onlineLoaded: false,
})

/** One shared live list of the user's games for the whole app (mounted at the root). */
export function MyGamesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [online, setOnline] = useState<Game[]>([])
  const [local, setLocal] = useState<Game[]>([])
  const [error, setError] = useState<string | null>(null)
  const [onlineLoaded, setOnlineLoaded] = useState(false) // first snapshot of online games received

  useEffect(() => {
    const refresh = () => listLocalGames().then(setLocal)
    refresh()
    return subscribeLocal(refresh)
  }, [])

  useEffect(() => {
    setOnlineLoaded(false)
    if (!user) {
      setOnline([])
      return
    }
    return subscribeMyOnlineGames(
      user.uid,
      (g) => {
        setOnline(g)
        setOnlineLoaded(true)
      },
      (e) => setError(e.message),
    )
  }, [user])

  useEffect(() => reconnectOnResume(), [])

  const value = useMemo(
    () => ({ games: [...online, ...local].sort((a, b) => b.updatedAt - a.updatedAt), error, onlineLoaded }),
    [online, local, error, onlineLoaded],
  )
  return createElement(MyGamesContext.Provider, { value }, children)
}
