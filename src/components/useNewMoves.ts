import { useEffect, useState } from 'react'

// How many history entries each game had the last time it was on screen on this device.
const seen = new Map<string, number>()

/**
 * Returns how many history entries the game had when this device last showed it, if moves have
 * happened since (otherwise null). Screens remount after every move, so this is how they know
 * which moves are new -- to play a sound or show a "your turn" pop-up once.
 * The first time a game is opened, nothing counts as new.
 */
export function useNewMoves(gameId: string, historyLength: number): number | null {
  const [previous] = useState(() => {
    const prev = seen.get(gameId)
    return prev !== undefined && historyLength > prev ? prev : null
  })
  useEffect(() => {
    seen.set(gameId, historyLength)
  }, [gameId, historyLength])
  return previous
}
