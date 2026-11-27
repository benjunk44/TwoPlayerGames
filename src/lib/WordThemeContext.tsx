import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { THEMES, type ThemeId, type WordTheme } from '../games/word/themes'

const KEY = 'twoplayergames.wordTheme'

interface ThemeState {
  theme: WordTheme
  setTheme: (id: ThemeId) => void
}

const WordThemeContext = createContext<ThemeState>({ theme: THEMES.traditional, setTheme: () => {} })

/** Each player's Tile Words color theme, saved on their own device. */
export function WordThemeProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<ThemeId>('traditional')

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        if (saved && saved in THEMES) setId(saved as ThemeId)
      })
      .catch(() => {})
  }, [])

  function setTheme(next: ThemeId) {
    setId(next)
    AsyncStorage.setItem(KEY, next).catch(() => {})
  }

  return <WordThemeContext.Provider value={{ theme: THEMES[id], setTheme }}>{children}</WordThemeContext.Provider>
}

export function useWordTheme(): ThemeState {
  return useContext(WordThemeContext)
}
