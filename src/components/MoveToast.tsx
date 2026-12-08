import { useEffect, useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors } from '../lib/theme'

/** A centered pop-up that fades after `ms` (tap to dismiss), e.g. "Callie played QUIZ — Your turn!". */
export default function MoveToast({ text, title, ms = 1500, color }: { text: string | null; title?: string; ms?: number; color?: string }) {
  const [visible, setVisible] = useState(!!text)
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setVisible(false), ms)
    return () => clearTimeout(t)
  }, [text, ms])
  if (!text || !visible) return null
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setVisible(false)}>
      <Pressable style={styles.backdrop} onPress={() => setVisible(false)}>
        <View style={[styles.card, color ? { backgroundColor: color } : null]}>
          <Text style={styles.text}>{text}</Text>
          {title ? <Text style={styles.title}>{title}</Text> : null}
        </View>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.accent, borderRadius: 20, paddingVertical: 20, paddingHorizontal: 24, alignItems: 'center', gap: 6, maxWidth: 340, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, elevation: 10 },
  text: { color: '#fff', fontSize: 16, textAlign: 'center', lineHeight: 22, fontWeight: '600' },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
})
