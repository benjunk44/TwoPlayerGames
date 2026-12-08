import { useState, type ReactNode } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { colors } from '../lib/theme'
import { GameButton } from './PlayerBar'

const dismissed = new Set<string>()

export interface SummaryRow {
  label: string
  values: (string | number)[]
}

/**
 * End-of-game pop-up shared by all games: a title, an optional table (one column per player),
 * any extra content, and Rematch / Close. Shown once per game per device.
 */
export default function GameOverSummary({
  gameId,
  show,
  title,
  subtitle,
  columns,
  rows,
  children,
  onRematch,
}: {
  gameId: string
  show: boolean
  title: string
  subtitle?: string
  columns?: string[]
  rows?: SummaryRow[]
  children?: ReactNode
  onRematch: () => void
}) {
  const [open, setOpen] = useState(show && !dismissed.has(gameId))
  if (!open) return null
  const close = () => {
    dismissed.add(gameId)
    setOpen(false)
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
            {columns && rows && rows.length > 0 && (
              <View style={styles.table}>
                <View style={styles.row}>
                  <Text style={[styles.head, { flex: 1.4, textAlign: 'left' }]} />
                  {columns.map((c) => (
                    <Text key={c} style={styles.head} numberOfLines={1}>
                      {c}
                    </Text>
                  ))}
                </View>
                {rows.map((r) => (
                  <View key={r.label} style={styles.row}>
                    <Text style={[styles.cell, { flex: 1.4, textAlign: 'left', fontWeight: '700' }]}>{r.label}</Text>
                    {r.values.map((v, i) => (
                      <Text key={i} style={styles.cell}>
                        {v}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            )}
            {children}
          </ScrollView>
          <View style={styles.buttons}>
            <GameButton label="Close" onPress={close} />
            <GameButton
              label="Rematch"
              primary
              onPress={() => {
                close()
                onRematch()
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  card: { backgroundColor: colors.background, borderRadius: 18, width: '100%', maxWidth: 520, maxHeight: '94%', overflow: 'hidden' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, textAlign: 'center' },
  sub: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  table: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: colors.border },
  head: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.textMuted, textAlign: 'right' },
  cell: { flex: 1, fontSize: 15, color: colors.text, textAlign: 'right' },
  buttons: { flexDirection: 'row', gap: 10, padding: 16, paddingTop: 0 },
})
