import { useState } from 'react'

// Remembers, per game, which turn has been revealed on this device. Card-game turns are made of
// several moves (draw, meld, discard), so the "pass the phone" screen should only appear when the
// turn actually passes to the other player, not after every move.
const revealedTurn = new Map<string, number>()

export function useTurnReveal(gameId: string, turnNumber: number, needed: boolean): [boolean, () => void] {
  const [revealed, setRevealed] = useState(!needed || revealedTurn.get(gameId) === turnNumber)
  return [
    revealed,
    () => {
      revealedTurn.set(gameId, turnNumber)
      setRevealed(true)
    },
  ]
}
