import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors } from '../lib/theme'

export interface PageInfo {
  title: string
  lines: string[]
}

/** Round (i) button that pops up a short "what to do on this page" summary. */
export default function InfoButton({ info, tint, onPress }: { info?: PageInfo; tint?: string; onPress?: () => void }) {
  const [open, setOpen] = useState(false)
  const color = tint ?? colors.accent
  return (
    <>
      <Pressable
        onPress={onPress ?? (() => setOpen(true))}
        hitSlop={10}
        accessibilityLabel="info"
        style={[styles.button, { borderColor: color }]}
      >
        <Text style={[styles.i, { color }]}>i</Text>
      </Pressable>
      {info && (
        <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
            <Pressable style={styles.card} onPress={() => {}}>
              <Text style={styles.title}>{info.title}</Text>
              {info.lines.map((line, k) => (
                <View key={k} style={styles.line}>
                  <Text style={styles.text}>•</Text>
                  <Text style={[styles.text, { flex: 1 }]}>{line}</Text>
                </View>
              ))}
              <Pressable onPress={() => setOpen(false)} style={styles.ok}>
                <Text style={styles.okText}>Got it</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  button: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  i: { fontWeight: '900', fontSize: 15, fontStyle: 'italic', fontFamily: 'Georgia, serif' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 18, gap: 10, width: '100%', maxWidth: 400 },
  title: { fontSize: 19, fontWeight: '800', color: colors.text },
  line: { flexDirection: 'row', gap: 8 },
  text: { fontSize: 15, lineHeight: 21, color: colors.text },
  ok: { alignSelf: 'flex-end', backgroundColor: colors.accent, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 18, marginTop: 4 },
  okText: { color: '#fff', fontWeight: '800' },
})
