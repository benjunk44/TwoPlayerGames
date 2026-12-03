import { useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { router } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import TextField from '../src/components/TextField'
import { useAuth } from '../src/lib/AuthContext'
import { joinGameByCode } from '../src/lib/games'
import { colors } from '../src/lib/theme'
import { PAGE_INFO } from '../src/lib/pageInfo'

export default function Join() {
  const { user } = useAuth()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function join() {
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      const id = await joinGameByCode(user, code)
      router.replace(`/game/${id}`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Screen title="Join a game" back info={PAGE_INFO.join}>
      <Text style={styles.sub}>Enter the 6-letter code your opponent sent you.</Text>
      <TextField
        label="Invite code"
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        autoCapitalize="characters"
        maxLength={6}
        placeholder="ABC234"
        onSubmitEditing={join}
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <Button label={busy ? 'Joining…' : 'Join'} onPress={join} disabled={busy || code.trim().length !== 6 || !user} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  sub: { color: colors.textMuted, fontSize: 14 },
  error: { color: colors.danger },
})
