import { useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import { isLocalId, subscribeMyOnlineGames, subscribeOnlineGame, type Game } from './games'
import { getLocalGame, listLocalGames, subscribeLocal } from './localGames'

export function useGame(id: string): { game: Game | null; loading: boolean; error: string | null } {
  const [game, setGame] = useState<Game | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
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
  }, [id])

  return { game, loading, error }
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
