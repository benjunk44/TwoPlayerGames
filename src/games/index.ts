// Registry of available games. Each game is a pure engine: (state, player, move) -> new state.
import { applyMove as applyWordMove, newGame as newWordGame, type Move as WordMove, type WordGameState } from './word/engine'
import { isWord } from './word/dictionary'
import {
  applyCheckersMove,
  newCheckersGame,
  pieceCounts,
  type CheckersMove,
  type CheckersState,
} from './checkers/engine'

export type PlayerIndex = 0 | 1
export type GameKind = 'word' | 'checkers'
export type AnyState = WordGameState | CheckersState
export type AnyMove = WordMove | CheckersMove

export interface GameInfo {
  kind: GameKind
  name: string
  tagline: string
  newState: () => AnyState
  apply: (state: AnyState, player: PlayerIndex, move: AnyMove) => { ok: true; state: AnyState } | { ok: false; error: string }
  /** Short score line from `me`'s point of view, e.g. "You 120 – 98". */
  score: (state: AnyState, me: PlayerIndex) => [number, number]
  scoreLabel: string
}

export const GAMES: Record<GameKind, GameInfo> = {
  word: {
    kind: 'word',
    name: 'Tile Words',
    tagline: 'Build crossing words from your 7 letter tiles.',
    newState: () => newWordGame(),
    apply: (s, p, m) => applyWordMove(s as WordGameState, p, m as WordMove, isWord),
    score: (s, me) => {
      const scores = (s as WordGameState).scores
      return [scores[me], scores[me === 0 ? 1 : 0]]
    },
    scoreLabel: 'points',
  },
  checkers: {
    kind: 'checkers',
    name: 'Checkers',
    tagline: 'Jump, capture, and crown your kings.',
    newState: () => newCheckersGame(),
    apply: (s, p, m) => applyCheckersMove(s as CheckersState, p, m as CheckersMove),
    score: (s, me) => {
      const counts = pieceCounts((s as CheckersState).board)
      return [counts[me], counts[me === 0 ? 1 : 0]]
    },
    scoreLabel: 'pieces',
  },
}

export const GAME_KINDS: GameKind[] = ['word', 'checkers']

export function isGameKind(value: string | undefined): value is GameKind {
  return value === 'word' || value === 'checkers'
}
