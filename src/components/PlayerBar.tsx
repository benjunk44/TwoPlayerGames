import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { colors } from '../lib/theme'

/** The two player cards at the top of a game: name, marker (piece color), and a value line. */
export function PlayerBar({
  names,
  me,
  turn,
  active,
  markers,
  values,
  subs,
}: {
  names: string[]
  me: 0 | 1 | null
  turn: 0 | 1
  active: boolean
  markers: ReactNode[]
  values: string[]
  /** Optional small line under each value. */
  subs?: string[]
}) {
  return (
    <View style={styles.row}>
      {([0, 1] as const).map((p) => (
        <View key={p} style={[styles.card, active && turn === p && styles.cardActive]}>
          <View style={styles.head}>
            {markers[p]}
            <Text style={styles.name} numberOfLines={1}>
              {names[p]}
              {me !== null && p === me ? ' (you)' : ''}
            </Text>
          </View>
          <Text style={styles.value}>{values[p]}</Text>
          {subs && <Text style={styles.sub}>{subs[p]}</Text>}
        </View>
      ))}
    </View>
  )
}

export function GameButton({
  label,
  onPress,
  primary,
  disabled,
}: {
  label: string
  onPress: () => void
  primary?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.button, primary && styles.primary, disabled && { opacity: 0.4 }]}>
      <Text style={primary ? styles.primaryText : styles.buttonText}>{label}</Text>
    </Pressable>
  )
}

/** Two-tap resign link. */
export function ResignLink({ armed, onPress }: { armed: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={[styles.link, armed && { color: colors.danger }]}>{armed ? 'Tap again to resign' : 'Resign'}</Text>
    </Pressable>
  )
}

export const gameStyles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', paddingHorizontal: 12, gap: 10 },
  status: { color: colors.textMuted, fontSize: 13, alignSelf: 'stretch', textAlign: 'center' },
  message: { color: colors.textMuted, fontSize: 14, textAlign: 'center', minHeight: 20 },
  error: { color: colors.danger, fontWeight: '600' },
  finished: { color: colors.text, fontSize: 16, fontWeight: '800' },
  actions: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 520, justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 520 },
  link: { color: colors.textMuted, fontSize: 13, paddingVertical: 6 },
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 520 },
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardActive: { borderColor: colors.accent },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { color: colors.textMuted, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  value: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 2 },
  sub: { color: colors.textMuted, fontSize: 12, marginTop: 1 },
  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  buttonText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  link: { color: colors.textMuted, fontSize: 13, paddingVertical: 6 },
})
