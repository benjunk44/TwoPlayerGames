// Registry of available games. Each game is a pure engine: (state, player, move) -> new state.
import { applyMove as applyWordMove, newGame as newWordGame, type Move as WordMove, type WordGameState } from './word/engine'
import { isWord } from './word/dictionary'
import { applyCheckersMove, newCheckersGame, pieceCounts, type CheckersMove, type CheckersState } from './checkers/engine'
import { applyFourMove, newFourGame, type FourMove, type FourState } from './four/engine'
import { applyBattleMove, newBattleGame, shipsLeft, type BattleMove, type BattleState } from './battle/engine'
import { applyGoMove, newGoGame, type GoMove, type GoState } from './go/engine'

export type PlayerIndex = 0 | 1
export type GameKind = 'word' | 'checkers' | 'four' | 'battle' | 'go'
export type AnyState = WordGameState | CheckersState | FourState | BattleState | GoState
export type AnyMove = WordMove | CheckersMove | FourMove | BattleMove | GoMove

export interface GameOptions {
  /** Go board size (9, 13, or 19). */
  size?: number
}

export interface GameInfo {
  kind: GameKind
  name: string
  tagline: string
  newState: (options?: GameOptions) => AnyState
  apply: (state: AnyState, player: PlayerIndex, move: AnyMove) => { ok: true; state: AnyState } | { ok: false; error: string }
  /** One-line status for game lists. `me` is the viewer's seat (0 for pass-and-play). */
  detail: (state: AnyState, me: PlayerIndex, local: boolean) => string
}

const versus = (a: number, b: number, me: PlayerIndex, local: boolean, unit: string) =>
  local ? `${a}–${b} ${unit}` : `You ${me === 0 ? a : b} – ${me === 0 ? b : a} them (${unit})`

export const GAMES: Record<GameKind, GameInfo> = {
  word: {
    kind: 'word',
    name: 'Tile Words',
    tagline: 'Build crossing words from your 7 letter tiles.',
    newState: () => newWordGame(),
    apply: (s, p, m) => applyWordMove(s as WordGameState, p, m as WordMove, isWord),
    detail: (s, me, local) => {
      const [a, b] = (s as WordGameState).scores
      return versus(a, b, me, local, 'points')
    },
  },
  checkers: {
    kind: 'checkers',
    name: 'Checkers',
    tagline: 'Jump, capture, and crown your kings.',
    newState: () => newCheckersGame(),
    apply: (s, p, m) => applyCheckersMove(s as CheckersState, p, m as CheckersMove),
    detail: (s, me, local) => {
      const [a, b] = pieceCounts((s as CheckersState).board)
      return versus(a, b, me, local, 'pieces')
    },
  },
  four: {
    kind: 'four',
    name: 'Four in a Row',
    tagline: 'Drop discs and line up four before they do.',
    newState: () => newFourGame(),
    apply: (s, p, m) => applyFourMove(s as FourState, p, m as FourMove),
    detail: (s) => `${(s as FourState).history.filter((h) => h.type === 'drop').length} discs played`,
  },
  battle: {
    kind: 'battle',
    name: 'Sea Battle',
    tagline: 'Hide your fleet, then hunt down theirs.',
    newState: () => newBattleGame(),
    apply: (s, p, m) => applyBattleMove(s as BattleState, p, m as BattleMove),
    detail: (s, me, local) => {
      const b = s as BattleState
      if (b.phase === 'setup') return 'Placing ships'
      const [x, y] = [shipsLeft(b, 0), shipsLeft(b, 1)]
      return local ? `${x}–${y} ships afloat` : `Ships afloat: you ${me === 0 ? x : y} – ${me === 0 ? y : x} them`
    },
  },
  go: {
    kind: 'go',
    name: 'Go',
    tagline: 'Surround territory with black and white stones.',
    newState: (options) => newGoGame(options?.size ?? 9),
    apply: (s, p, m) => applyGoMove(s as GoState, p, m as GoMove),
    detail: (s) => {
      const g = s as GoState
      const moves = g.history.filter((h) => h.type === 'place').length
      return `${g.size}×${g.size} · ${moves} stones played${g.phase === 'scoring' ? ' · scoring' : ''}`
    },
  },
}

export const GAME_KINDS: GameKind[] = ['word', 'checkers', 'four', 'battle', 'go']

export function isGameKind(value: string | undefined): value is GameKind {
  return value !== undefined && value in GAMES
}

/** Who moves first is a coin flip; for Go, whoever moves first plays black. */
export function startingState(kind: GameKind, options?: GameOptions): AnyState {
  const state = GAMES[kind].newState(options)
  state.turn = Math.random() < 0.5 ? 0 : 1
  if (kind === 'go') (state as GoState).black = state.turn
  return state
}
