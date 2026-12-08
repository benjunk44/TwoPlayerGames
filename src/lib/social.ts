// Profiles, friend codes, and friendships (Firestore).
//
// profiles/{uid}       { name, friendCode }            readable by any signed-in user
// friendCodes/{code}   { uid }                         lookup for "add a friend"
// friendships/{a_b}    { members: [a, b] }             made when someone adds a friend code
//
// Anyone you've played an online game with also counts as a friend (derived from games).
import { arrayUnion, collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, type Firestore } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from './firebase'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function requireDb(): Firestore {
  if (!db) throw new Error("Online play isn't set up yet.")
  return db
}

export function displayNameOf(user: User): string {
  return user.displayName || user.email?.split('@')[0] || 'Player'
}

export interface Profile {
  uid: string
  name: string
  friendCode: string
}

/** Makes sure the signed-in user has a profile and a friend code; returns it. */
export async function ensureProfile(user: User): Promise<Profile> {
  const firestore = requireDb()
  const ref = doc(firestore, 'profiles', user.uid)
  const snap = await getDoc(ref)
  const name = displayNameOf(user)
  if (snap.exists()) {
    const data = snap.data()
    if (data.name !== name) await setDoc(ref, { name }, { merge: true })
    return { uid: user.uid, name, friendCode: data.friendCode }
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = ''
    for (let i = 0; i < 6; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
    const codeRef = doc(firestore, 'friendCodes', code)
    if ((await getDoc(codeRef)).exists()) continue
    await setDoc(codeRef, { uid: user.uid, createdAt: serverTimestamp() })
    await setDoc(ref, { name, friendCode: code, createdAt: serverTimestamp() })
    return { uid: user.uid, name, friendCode: code }
  }
  throw new Error("Couldn't create a friend code — try again.")
}

const pairId = (a: string, b: string) => [a, b].sort().join('_')

export async function addFriendByCode(user: User, rawCode: string): Promise<string> {
  const firestore = requireDb()
  const code = rawCode.trim().toUpperCase()
  const snap = await getDoc(doc(firestore, 'friendCodes', code))
  if (!snap.exists()) throw new Error('No one has that friend code.')
  const friendUid = snap.data().uid as string
  if (friendUid === user.uid) throw new Error("That's your own friend code.")
  await setDoc(doc(firestore, 'friendships', pairId(user.uid, friendUid)), {
    members: [user.uid, friendUid].sort(),
    createdAt: serverTimestamp(),
  })
  const profile = await getDoc(doc(firestore, 'profiles', friendUid))
  return profile.exists() ? (profile.data().name as string) : 'your friend'
}

/** Live list of uids connected to `uid` through friend codes. */
export function subscribeFriendUids(uid: string, onUids: (uids: string[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(collection(requireDb(), 'friendships'), where('members', 'array-contains', uid)),
    (snap) => onUids(snap.docs.flatMap((d) => (d.data().members as string[]).filter((m) => m !== uid))),
    onError,
  )
}

export async function getProfileNames(uids: string[]): Promise<Record<string, string>> {
  const firestore = requireDb()
  const entries = await Promise.all(
    uids.map(async (uid) => {
      try {
        const snap = await getDoc(doc(firestore, 'profiles', uid))
        return [uid, snap.exists() ? (snap.data().name as string) : ''] as const
      } catch {
        return [uid, ''] as const
      }
    }),
  )
  return Object.fromEntries(entries)
}

/** Game tiles this user removed from their Current Games list (stats are unaffected). */
export function subscribeHiddenGames(uid: string, onIds: (ids: string[]) => void) {
  return onSnapshot(
    doc(requireDb(), 'users', uid),
    (snap) => onIds((snap.exists() && (snap.data().hiddenGames as string[])) || []),
    () => onIds([]),
  )
}

export async function hideGame(uid: string, gameId: string): Promise<void> {
  await setDoc(doc(requireDb(), 'users', uid), { hiddenGames: arrayUnion(gameId) }, { merge: true })
}
