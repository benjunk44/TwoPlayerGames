// Game records, shared by online (Firestore) and on-this-phone (pass-and-play) games.
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './firebase'
import { GAMES, playersToMove, startingState, type AnyMove, type AnyState, type GameKind, type GameOptions, type PlayerIndex } from '../games'

export type { GameKind } from '../games'
export type GameStatus = 'waiting' | 'invited' | 'active' | 'finished'

export interface Game {
  id: string
  kind: GameKind
  mode: 'online' | 'local'
  playerUids: string[]
  playerNames: [string, string | null]
  status: GameStatus
  inviteCode?: string
  state: AnyState
  version: number
  updatedAt: number
  rematchId?: string
  /** Games against the computer (on this phone): which seat it plays and how well. */
  ai?: { seat: PlayerIndex; level: 1 | 2 | 3 | 4 | 5 }
}

const NOT_CONFIGURED = "Online play isn't set up yet — Firebase hasn't been configured."

function requireDb(): Firestore {
  if (!db) throw new Error(NOT_CONFIGURED)
  return db
}

function displayName(user: User): string {
  return user.displayName || user.email?.split('@')[0] || 'Player'
}

// No 0/O/1/I so codes are easy to read aloud.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function makeInviteCode(): string {
  let code = ''
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  return code
}

/** Rematches keep the same settings (e.g. Go board size). */
function optionsOf(game: Game): GameOptions {
  if (game.kind === 'go') return { size: (game.state as { size: number }).size }
  if (game.kind === 'highland') {
    const h = game.state as { rounds: number; rules?: 'traditional' | 'callie' }
    return { rounds: h.rounds, rules: h.rules ?? 'traditional' }
  }
  if (game.kind === 'caljo') return { quick: !!(game.state as { quick?: boolean }).quick }
  return {}
}

function fromDoc(id: string, data: DocumentData): Game {
  return {
    id,
    kind: data.kind,
    mode: 'online',
    playerUids: data.playerUids,
    playerNames: data.playerNames,
    status: data.status,
    inviteCode: data.inviteCode,
    state: JSON.parse(data.stateJson),
    version: data.version,
    updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
    rematchId: data.rematchId,
  }
}

// ---------- online ----------

export async function createOnlineGame(user: User, kind: GameKind, options?: GameOptions): Promise<string> {
  const ref = await addDoc(collection(requireDb(), 'games'), {
    kind,
    playerUids: [user.uid],
    playerNames: [displayName(user), null],
    status: 'waiting',
    inviteCode: makeInviteCode(),
    stateJson: JSON.stringify(startingState(kind, options)),
    version: 0,
    turnUid: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

export async function joinGameByCode(user: User, rawCode: string): Promise<string> {
  const firestore = requireDb()
  const code = rawCode.trim().toUpperCase()
  const snap = await getDocs(
    query(collection(firestore, 'games'), where('inviteCode', '==', code), where('status', '==', 'waiting'), limit(1)),
  )
  if (snap.empty) throw new Error('No open game with that code.')
  const ref = snap.docs[0].ref

  await runTransaction(firestore, async (tx) => {
    const current = await tx.get(ref)
    const data = current.data()
    if (!data || data.status !== 'waiting') throw new Error('That game has already started.')
    if (data.playerUids[0] === user.uid) throw new Error("That's your own game — send the code to your opponent.")
    const state: AnyState = JSON.parse(data.stateJson)
    const playerUids = [data.playerUids[0], user.uid]
    tx.update(ref, {
      playerUids,
      playerNames: [data.playerNames[0], displayName(user)],
      status: 'active',
      turnUid: turnUidFor(data.kind, state, playerUids),
      updatedAt: serverTimestamp(),
    })
  })
  return ref.id
}

/** Invite a friend directly (no code). They accept from their Current Games tab. */
export async function createInviteGame(
  user: User,
  kind: GameKind,
  friend: { uid: string; name: string },
  options?: GameOptions,
): Promise<string> {
  const ref = await addDoc(collection(requireDb(), 'games'), {
    kind,
    playerUids: [user.uid, friend.uid],
    playerNames: [displayName(user), friend.name],
    status: 'invited',
    stateJson: JSON.stringify(startingState(kind, options)),
    version: 0,
    turnUid: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

export async function acceptInvite(user: User, id: string): Promise<void> {
  const firestore = requireDb()
  const ref = doc(firestore, 'games', id)
  await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(ref)
    const data = snap.data()
    if (!data || data.status !== 'invited') throw new Error('That invitation is no longer open.')
    if (data.playerUids[1] !== user.uid) throw new Error("This invitation isn't for you.")
    const state: AnyState = JSON.parse(data.stateJson)
    tx.update(ref, {
      status: 'active',
      playerNames: [data.playerNames[0], displayName(user)],
      turnUid: turnUidFor(data.kind, state, data.playerUids),
      updatedAt: serverTimestamp(),
    })
  })
}

/** Decline an invitation, cancel one you sent, or cancel an unused invite code. */
export async function cancelGame(id: string): Promise<void> {
  await deleteDoc(doc(requireDb(), 'games', id))
}

export function subscribeOnlineGame(id: string, onGame: (game: Game | null) => void, onError: (e: Error) => void) {
  return onSnapshot(
    doc(requireDb(), 'games', id),
    (snap) => onGame(snap.exists() ? fromDoc(snap.id, snap.data()) : null),
    onError,
  )
}

/** Reads the game straight from the server, skipping any local cache. */
export async function fetchOnlineGame(id: string): Promise<Game | null> {
  const snap = await getDocFromServer(doc(requireDb(), 'games', id))
  return snap.exists() ? fromDoc(snap.id, snap.data()) : null
}

export function subscribeMyOnlineGames(uid: string, onGames: (games: Game[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(collection(requireDb(), 'games'), where('playerUids', 'array-contains', uid)),
    (snap) => onGames(snap.docs.map((d) => fromDoc(d.id, d.data()))),
    onError,
  )
}

export async function submitOnlineMove(id: string, uid: string, move: AnyMove): Promise<void> {
  const firestore = requireDb()
  const ref = doc(firestore, 'games', id)
  await runTransaction(firestore, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('Game not found.')
    const game = fromDoc(snap.id, snap.data())
    const player = game.playerUids.indexOf(uid) as PlayerIndex | -1
    if (player === -1) throw new Error("You're not in this game.")
    if (game.status !== 'active') throw new Error('This game is not in progress.')
    const result = GAMES[game.kind].apply(game.state, player, move)
    if (!result.ok) throw new Error(result.error)
    tx.update(ref, {
      stateJson: JSON.stringify(result.state),
      status: result.state.status,
      turnUid: turnUidFor(game.kind, result.state, game.playerUids),
      version: game.version + 1,
      updatedAt: serverTimestamp(),
    })
  })
}

/** Starts a new game with the same two players and links it from the finished one. */
// Both players may tap Rematch at the same moment: the check and the creation happen in one
// transaction, so whoever is second gets the first player's new game instead of a duplicate.
export async function createOnlineRematch(game: Game, user: User): Promise<string> {
  if (game.rematchId) return game.rematchId
  const firestore = requireDb()
  const me = game.playerUids.indexOf(user.uid)
  const them = me === 0 ? 1 : 0
  const state = startingState(game.kind, optionsOf(game))
  const playerUids = [user.uid, game.playerUids[them]]
  const gameRef = doc(firestore, 'games', game.id)
  const ref = doc(collection(firestore, 'games'))
  return runTransaction(firestore, async (tx) => {
    const current = await tx.get(gameRef)
    const existing = current.data()?.rematchId as string | undefined
    if (existing) return existing
    tx.set(ref, {
    kind: game.kind,
    playerUids,
    playerNames: [game.playerNames[me], game.playerNames[them]],
    status: 'active',
    stateJson: JSON.stringify(state),
    version: 0,
    turnUid: turnUidFor(game.kind, state, playerUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    tx.update(gameRef, { rematchId: ref.id })
    return ref.id
  })
}

// ---------- shared helpers ----------

export function newLocalGame(names: [string, string], kind: GameKind, options?: GameOptions): Game {
  return {
    id: `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    kind,
    mode: 'local',
    playerUids: ['p0', 'p1'],
    playerNames: names,
    status: 'active',
    state: startingState(kind, options),
    version: 0,
    updatedAt: Date.now(),
  }
}

export { optionsOf }

export function isLocalId(id: string): boolean {
  return id.startsWith('local-')
}

export function isYourTurn(game: Game, uid: string | undefined): boolean {
  if (game.status !== 'active') return false
  if (game.mode === 'local') return true
  return playersToMove(game.kind, game.state).some((p) => game.playerUids[p] === uid)
}

/** Firestore `turnUid` value meaning both players may move (Sea Battle fleet setup, Caljo opening flips). */
export const BOTH_TURN = '*both*'

/** Who the security rules should let move next. */
function turnUidFor(kind: GameKind, state: AnyState, uids: string[]): string | null {
  const ps = playersToMove(kind, state)
  if (ps.length === 0) return null
  return ps.length > 1 ? BOTH_TURN : (uids[ps[0]] ?? null)
}
