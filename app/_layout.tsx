import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ActivityIndicator, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from '../src/lib/AuthContext'
import { WordThemeProvider } from '../src/lib/WordThemeContext'
import { colors } from '../src/lib/theme'

function RootNavigator() {
  const { initializing } = useAuth()
  if (initializing) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <WordThemeProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </WordThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  )
}
