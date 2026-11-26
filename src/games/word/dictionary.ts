import { WORDS } from './words.generated'

let wordSet: Set<string> | null = null

/** Lazily builds the ~270k-word set the first time it's needed. */
export function isWord(word: string): boolean {
  if (!wordSet) wordSet = new Set(WORDS.split('\n'))
  return wordSet.has(word.toUpperCase())
}
