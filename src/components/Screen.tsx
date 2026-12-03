import type { ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors } from '../lib/theme'
import InfoButton, { type PageInfo } from './InfoButton'

export default function Screen({
  title,
  back,
  scroll = true,
  background,
  tint,
  right,
  info,
  children,
}: {
  title?: string
  back?: boolean
  scroll?: boolean
  /** Overrides for themed screens (Tile Words). */
  background?: string
  tint?: string
  /** Optional control shown at the top right (e.g. a refresh button). */
  right?: ReactNode
  /** "What to do on this page" summary behind an (i) button at the top right. */
  info?: PageInfo
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  const header = (title || back || right || info) && (
    <View style={styles.header}>
      {(back || right || info) && (
        <View style={styles.topRow}>
          {back ? (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={12}>
              <Text style={[styles.back, tint ? { color: tint } : null]}>‹ Back</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <View style={styles.topRight}>
            {info && <InfoButton info={info} tint={tint} />}
            {right}
          </View>
        </View>
      )}
      {title && <Text style={styles.title}>{title}</Text>}
    </View>
  )
  const style = { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }
  if (!scroll) {
    return (
      <View style={[styles.screen, style, background ? { backgroundColor: background } : null]}>
        {header}
        {children}
      </View>
    )
  }
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, style]}>
      {header}
      {children}
    </ScrollView>
  )
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
}: {
  label: string
  onPress: () => void
  variant?: 'primary' | 'secondary'
  disabled?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, variant === 'secondary' && styles.secondary, disabled && { opacity: 0.4 }]}
    >
      <Text style={[styles.buttonText, variant === 'secondary' && { color: colors.text }]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, gap: 16, maxWidth: 560, width: '100%', alignSelf: 'center' },
  header: { gap: 4, paddingHorizontal: 4 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 28 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  back: { color: colors.accent, fontSize: 16, fontWeight: '600', paddingVertical: 4 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800' },
  button: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
})
