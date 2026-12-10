// Pass-and-play games, kept on this device with AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { GAMES, playersToMove, type AnyMove } from '../games'
import type { GameOptions } from '../games'
import { AI_LEVELS } from '../games/checkers/ai'
import { newLocalGame, optionsOf, type Game, type GameKind } from './games'

const KEY = 'twoplayergames.localGames.v1'

let cache: Record<string, Game> | null = null
const listeners = new Set<() => void>()

async function load(): Promise<Record<string, Game>> {
  if (cache) return cache
  try {
    const raw = await AsyncStorage.getItem(KEY)
    cache = raw ? JSON.parse(raw) : {}
  } catch {
    cache = {}
  }
  return cache!
}

async function save(): Promise<void> {
  listeners.forEach((l) => l())
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    // Storage unavailable (e.g. private browsing) -- the game still works for this session.
  }
}

export function subscribeLocal(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function listLocalGames(): Promise<Game[]> {
  return Object.values(await load())
}

export async function getLocalGame(id: string): Promise<Game | null> {
  return (await load())[id] ?? null
}

export async function createLocalGame(names: [string, string], kind: GameKind, options?: GameOptions): Promise<string> {
  const games = await load()
  const game = newLocalGame(names, kind, options)
  games[game.id] = game
  await save()
  return game.id
}

/** A game against the computer: you sit in seat 0, the computer in seat 1. */
export async function createComputerGame(name: string, kind: GameKind, level: 1 | 2 | 3 | 4 | 5): Promise<string> {
  const games = await load()
  const game: Game = { ...newLocalGame([name || 'You', `Computer (${AI_LEVELS[level].name})`], kind), ai: { seat: 1, level } }
  games[game.id] = game
  await save()
  return game.id
}

export async function submitLocalMove(id: string, move: AnyMove): Promise<void> {
  const games = await load()
  const game = games[id]
  if (!game) throw new Error('Game not found.')
  // In pass-and-play, whoever is holding the phone acts for the current player; resigning
  // comes from the player whose turn it is.
  const player = move.type === 'resign' ? game.state.turn : (playersToMove(game.kind, game.state)[0] ?? game.state.turn)
  const result = GAMES[game.kind].apply(game.state, player, move)
  if (!result.ok) throw new Error(result.error)
  games[id] = {
    ...game,
    state: result.state,
    status: result.state.status,
    version: game.version + 1,
    updatedAt: Date.now(),
  }
  await save()
}

export async function createLocalRematch(id: string): Promise<string> {
  const games = await load()
  const game = games[id]
  if (!game) throw new Error('Game not found.')
  if (game.rematchId && games[game.rematchId]) return game.rematchId
  const next = newLocalGame([game.playerNames[0], game.playerNames[1] ?? 'Player 2'], game.kind, optionsOf(game))
  if (game.ai) next.ai = game.ai
  games[next.id] = next
  games[id] = { ...game, rematchId: next.id }
  await save()
  return next.id
}

export async function deleteLocalGame(id: string): Promise<void> {
  const games = await load()
  delete games[id]
  await save()
}
