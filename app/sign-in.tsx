import { useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import Screen, { Button } from '../src/components/Screen'
import TextField from '../src/components/TextField'
import { friendlyAuthError, signIn, signUp } from '../src/lib/auth'
import { colors } from '../src/lib/theme'
import { PAGE_INFO } from '../src/lib/pageInfo'

export default function SignIn() {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = email.includes('@') && password.length >= 6 && (!creating || name.trim().length > 0) && !busy

  async function submit() {
    if (!canSubmit) return
    setBusy(true)
    setError(null)
    try {
      if (creating) await signUp(name, email, password)
      else await signIn(email, password)
      router.replace('/')
    } catch (e) {
      setError(friendlyAuthError(e))
      setBusy(false)
    }
  }

  return (
    <Screen title={creating ? 'Create account' : 'Sign in'} back info={PAGE_INFO.signIn}>
      <Text style={styles.sub}>You each need an account so the app knows whose turn it is.</Text>
      <View style={styles.form}>
        {creating && (
          <TextField label="Your name (shown to your opponent)" value={name} onChangeText={setName} autoCapitalize="words" />
        )}
        <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" textContentType="emailAddress" />
        <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} />
        {error && <Text style={styles.error}>{error}</Text>}
        {busy ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Button label={creating ? 'Create account' : 'Sign in'} onPress={submit} disabled={!canSubmit} />
        )}
        <Pressable onPress={() => { setCreating(!creating); setError(null) }} style={{ alignSelf: 'center' }}>
          <Text style={styles.link}>{creating ? 'Already have an account? Sign in' : 'New here? Create an account'}</Text>
        </Pressable>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  sub: { color: colors.textMuted, fontSize: 14 },
  form: { gap: 14 },
  error: { color: colors.danger, fontSize: 13 },
  link: { color: colors.accent, fontSize: 14, padding: 8 },
})
