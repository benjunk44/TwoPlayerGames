import { useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { isJoker } from '../../games/rummy/engine'
import { colors } from '../../lib/theme'

const SUIT: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' }
const RANK: Record<string, string> = { T: '10' }
const RED = '#C62828'
const BLACK = '#1E1E1E'

export const CARD_W = 46
export const CARD_H = 66

export function PlayingCard({
  card,
  scale = 1,
  selected,
  highlight,
  drawn,
  mustPlay,
  onPress,
}: {
  card: string
  scale?: number
  selected?: boolean
  highlight?: boolean
  /** Just drawn this turn: shown with a yellow face. */
  drawn?: boolean
  /** Must be melded this turn (taken from deep in the discard pile): shown green. */
  mustPlay?: boolean
  onPress?: () => void
}) {
  const w = CARD_W * scale
  const h = CARD_H * scale
  const joker = isJoker(card)
  const color = joker ? '#6A1B9A' : card[1] === 'H' || card[1] === 'D' ? RED : BLACK
  const rank = joker ? '★' : (RANK[card[0]] ?? card[0])
  const suit = joker ? 'JKR' : SUIT[card[1]]
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={`card ${card}`}
      style={[
        styles.card,
        { width: w, height: h, borderRadius: 6 * scale },
        drawn && !mustPlay && styles.drawn,
        mustPlay && styles.mustPlay,
        selected && styles.selected,
        highlight && styles.highlight,
      ]}
    >
      <Text style={[styles.corner, { color, fontSize: 15 * scale }]}>{rank}</Text>
      <Text style={[styles.cornerSuit, { color, fontSize: (joker ? 8 : 13) * scale }]}>{suit}</Text>
      <Text style={[styles.center, { color, fontSize: (joker ? 20 : 24) * scale }]}>{joker ? '🃏' : SUIT[card[1]]}</Text>
    </Pressable>
  )
}

export function CardBack({ scale = 1, label }: { scale?: number; label?: string }) {
  return (
    <View style={[styles.back, { width: CARD_W * scale, height: CARD_H * scale, borderRadius: 6 * scale }]}>
      <View style={styles.backInner}>{label ? <Text style={styles.backLabel}>{label}</Text> : null}</View>
    </View>
  )
}

/** A fanned, horizontally scrollable hand. Overlap shrinks to fit when there are many cards. */
export function Hand<T extends string>({
  cards,
  render,
  cardWidth,
  maxWidth,
}: {
  cards: T[]
  render: (card: T) => ReactNode
  cardWidth: number
  maxWidth: number
}) {
  const [width, setWidth] = useState(maxWidth)
  const n = cards.length
  const step = n <= 1 ? cardWidth : Math.min(cardWidth + 4, Math.max(cardWidth * 0.42, (width - cardWidth) / (n - 1)))
  return (
    <View style={{ width: '100%', maxWidth }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 2 }}>
        {cards.map((c, i) => (
          <View key={c} style={{ marginLeft: i === 0 ? 0 : step - cardWidth }}>
            {render(c)}
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C9C2B5',
    paddingHorizontal: 4,
    paddingTop: 2,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  selected: { transform: [{ translateY: -10 }], borderColor: colors.accent, borderWidth: 2 },
  highlight: { borderColor: '#F2B705', borderWidth: 2 },
  drawn: { backgroundColor: '#FFF1A8', borderColor: '#E0A800', borderWidth: 2.5 },
  mustPlay: { backgroundColor: '#C9F2D3', borderColor: '#1E9A4B', borderWidth: 3 },
  corner: { fontWeight: '800', lineHeight: undefined },
  cornerSuit: { fontWeight: '700', marginTop: -3 },
  center: { position: 'absolute', right: 4, bottom: 2 },
  back: { backgroundColor: '#2F5D8C', padding: 3, borderWidth: 1, borderColor: '#1F3F60' },
  backInner: { flex: 1, borderRadius: 4, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' },
  backLabel: { color: '#fff', fontWeight: '800', fontSize: 14 },
})
