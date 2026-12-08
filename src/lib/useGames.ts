import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from './AuthContext'
import { fetchOnlineGame, isLocalId, subscribeMyOnlineGames, subscribeOnlineGame, type Game } from './games'
import { getLocalGame, listLocalGames, subscribeLocal } from './localGames'
import { reconnectOnResume, resetConnection, withTimeout } from './connection'
import { hideGame, subscribeHiddenGames } from './social'
import { cancelGame } from './games'
import { deleteLocalGame } from './localGames'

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
export function useMyGames(): MyGames {
  return useContext(MyGamesContext)
}

interface MyGames {
  games: Game[] // every game, including hidden ones (stats use these)
  visible: Game[] // games not removed from the Current Games list
  error: string | null
  onlineLoaded: boolean
  /** Remove a game tile: hides a finished game, cancels an unused invite code, deletes a phone game. */
  remove: (game: Game) => Promise<void>
}

const MyGamesContext = createContext<MyGames>({
  games: [],
  visible: [],
  error: null,
  onlineLoaded: false,
  remove: async () => {},
})

/** One shared live list of the user's games for the whole app (mounted at the root). */
export function MyGamesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [online, setOnline] = useState<Game[]>([])
  const [local, setLocal] = useState<Game[]>([])
  const [error, setError] = useState<string | null>(null)
  const [onlineLoaded, setOnlineLoaded] = useState(false) // first snapshot of online games received
  const [hidden, setHidden] = useState<string[]>([])

  useEffect(() => {
    if (!user) {
      setHidden([])
      return
    }
    try {
      return subscribeHiddenGames(user.uid, setHidden)
    } catch {
      return
    }
  }, [user])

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

  const value = useMemo(() => {
    const games = [...online, ...local].sort((a, b) => b.updatedAt - a.updatedAt)
    const hiddenSet = new Set(hidden)
    const remove = async (game: Game) => {
      if (game.mode === 'local') return deleteLocalGame(game.id)
      if (game.status === 'waiting' || game.status === 'invited') return cancelGame(game.id)
      if (user) {
        setHidden((h) => [...h, game.id]) // instant; the saved list catches up
        await hideGame(user.uid, game.id)
      }
    }
    return { games, visible: games.filter((g) => !hiddenSet.has(g.id)), error, onlineLoaded, remove }
  }, [online, local, error, onlineLoaded, hidden, user])
  return createElement(MyGamesContext.Provider, { value }, children)
}
