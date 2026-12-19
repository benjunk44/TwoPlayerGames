// Registry of available games. Each game is a pure engine: (state, player, move) -> new state.
import { applyMove as applyWordMove, newGame as newWordGame, type Move as WordMove, type WordGameState } from './word/engine'
import { isWord } from './word/dictionary'
import { applyCheckersMove, newCheckersGame, pieceCounts, type CheckersMove, type CheckersState } from './checkers/engine'
import { applyFourMove, newFourGame, type FourMove, type FourState } from './four/engine'
import { applyBattleMove, newBattleGame, shipsLeft, type BattleMove, type BattleState } from './battle/engine'
import { applyGoMove, newGoGame, type GoMove, type GoState } from './go/engine'
import { applyRummyMove, newRummyGame, setFirstPlayer as rummyFirst, type RummyMove, type RummyState } from './rummy/engine'
import {
  applyHighlandMove,
  newHighlandGame,
  setFirstPlayer as highlandFirst,
  type HighlandMove,
  type HighlandState,
} from './highland/engine'
import {
  applyCaljoMove,
  newCaljoGame,
  setFirstPlayer as caljoFirst,
  setupPending as caljoSetupPending,
  visibleSum,
  type CaljoMove,
  type CaljoState,
} from './caljo/engine'
import {
  applyTwentyTwoMove,
  newTwentyTwoGame,
  setFirstPlayer as twentyTwoFirst,
  KNOCKOUT,
  type TwentyTwoMove,
  type TwentyTwoState,
} from './twentytwo/engine'

export type PlayerIndex = 0 | 1
export type GameKind = 'word' | 'checkers' | 'four' | 'battle' | 'go' | 'rummy' | 'highland' | 'caljo' | 'twentytwo'
export type AnyState = WordGameState | CheckersState | FourState | BattleState | GoState | RummyState | HighlandState | CaljoState | TwentyTwoState
export type AnyMove = WordMove | CheckersMove | FourMove | BattleMove | GoMove | RummyMove | HighlandMove | CaljoMove | TwentyTwoMove

export interface GameOptions {
  /** Go board size (9, 13, or 19). */
  size?: number
  /** Highland Exploration: 1 (quick) or 3 rounds. */
  rounds?: number
  /** Highland Exploration ruleset. */
  rules?: 'traditional' | 'callie'
  /** Caljo: a single round instead of playing to 100. */
  quick?: boolean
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
  rummy: {
    kind: 'rummy',
    name: 'Rummy 500',
    tagline: 'Meld sets and runs — first to 500 points wins.',
    newState: () => newRummyGame(),
    apply: (s, p, m) => applyRummyMove(s as RummyState, p, m as RummyMove),
    detail: (s, me, local) => {
      const r = s as RummyState
      return `Round ${r.round} · ` + versus(r.totals[0], r.totals[1], me, local, 'points')
    },
  },
  highland: {
    kind: 'highland',
    name: 'Highland Exploration',
    tagline: 'Fund expeditions across the Highlands — but every route costs you.',
    newState: (options) => newHighlandGame(options?.rounds ?? 3, Math.random, options?.rules ?? 'traditional'),
    apply: (s, p, m) => applyHighlandMove(s as HighlandState, p, m as HighlandMove),
    detail: (s, me, local) => {
      const h = s as HighlandState
      return `${h.rules === 'callie' ? "Callie's Custom · " : ''}Round ${h.round} of ${h.rounds} · ` + versus(h.totals[0], h.totals[1], me, local, 'points')
    },
  },
  caljo: {
    kind: 'caljo',
    name: 'Caljo',
    tagline: 'Flip and swap your 12 cards — lowest score wins.',
    newState: (options) => newCaljoGame(!!options?.quick),
    apply: (s, p, m) => applyCaljoMove(s as CaljoState, p, m as CaljoMove),
    detail: (s, me, local) => {
      const c = s as CaljoState
      const round = c.quick ? 'Quick game' : `Round ${c.round}`
      if (c.status === 'active' && c.phase === 'setup') return `${round} · flipping cards`
      if (c.status === 'active' && c.round === 1 && c.quick) {
        const [a, b] = [visibleSum(c.grids[0]), visibleSum(c.grids[1])]
        return `${round} · ` + versus(a, b, me, local, 'showing')
      }
      return `${round} · ` + versus(c.totals[0], c.totals[1], me, local, 'points')
    },
  },
  twentytwo: {
    kind: 'twentytwo',
    name: 'Twenty-Two',
    tagline: "Don't win the last trick — 22 penalty points and you're out.",
    newState: () => newTwentyTwoGame(),
    apply: (s, p, m) => applyTwentyTwoMove(s as TwentyTwoState, p, m as TwentyTwoMove),
    detail: (s, me, local) => {
      const t = s as TwentyTwoState
      return `Hand ${t.hand} · ` + versus(t.points[0], t.points[1], me, local, `penalty pts, out at ${KNOCKOUT}`)
    },
  },
}

export const GAME_KINDS: GameKind[] = ['word', 'checkers', 'four', 'battle', 'go', 'rummy', 'highland', 'caljo', 'twentytwo']

export function isGameKind(value: string | undefined): value is GameKind {
  return value !== undefined && value in GAMES
}

/** Who moves first is a coin flip; for Go, whoever moves first plays black. */
export function startingState(kind: GameKind, options?: GameOptions): AnyState {
  const state = GAMES[kind].newState(options)
  state.turn = Math.random() < 0.5 ? 0 : 1
  if (kind === 'go') (state as GoState).black = state.turn
  if (kind === 'rummy') rummyFirst(state as RummyState, state.turn)
  if (kind === 'highland') highlandFirst(state as HighlandState, state.turn)
  if (kind === 'caljo') caljoFirst(state as CaljoState, state.turn)
  if (kind === 'twentytwo') twentyTwoFirst(state as TwentyTwoState, state.turn)
  return state
}

/** Players who may move right now. Sea Battle setup and Caljo's opening flips let both players move at once. */
export function playersToMove(kind: GameKind, state: AnyState): PlayerIndex[] {
  if (state.status !== 'active') return []
  if (kind === 'battle') {
    const b = state as BattleState
    if (b.phase === 'setup') return ([0, 1] as PlayerIndex[]).filter((p) => !b.fleets[p])
  }
  if (kind === 'caljo' && (state as CaljoState).phase === 'setup') return caljoSetupPending(state as CaljoState)
  return [state.turn]
}
