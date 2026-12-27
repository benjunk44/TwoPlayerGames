import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ActivityIndicator, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '../src/lib/AuthContext'
import { WordThemeProvider } from '../src/lib/WordThemeContext'
import { MyGamesProvider } from '../src/lib/useGames'
import TurnWatcher from '../src/components/TurnWatcher'
import InstallPrompt from '../src/components/InstallPrompt'
import { colors } from '../src/lib/theme'
import { startAutoUpdate } from '../src/lib/autoUpdate'

function RootNavigator() {
  const { initializing } = useAuth()
  if (initializing) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
      <TurnWatcher />
      <InstallPrompt />
    </>
  )
}

export default function RootLayout() {
  useEffect(() => startAutoUpdate(), [])
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <MyGamesProvider>
          <WordThemeProvider>
            <StatusBar style="dark" />
            <RootNavigator />
          </WordThemeProvider>
        </MyGamesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  )
}
