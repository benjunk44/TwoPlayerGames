import { Pressable, StyleSheet, View } from 'react-native'
import type { Color } from '../../games/go/engine'

export const STONE = ['#1C1C1C', '#F7F6F0'] as const

function starPoints(size: number): number[] {
  const edge = size >= 13 ? 3 : 2
  const mid = Math.floor(size / 2)
  const far = size - 1 - edge
  const pts =
    size >= 19
      ? [edge, mid, far].flatMap((r) => [edge, mid, far].map((c) => [r, c]))
      : [[edge, edge], [edge, far], [far, edge], [far, far], [mid, mid]]
  return pts.map(([r, c]) => r * size + c)
}

export interface PointMark {
  ghost?: Color // translucent preview stone
  dead?: boolean // stone marked dead during scoring
  territory?: Color | null
  last?: boolean
}

/** A Go board drawn with Views: grid lines, star points, stones, and tappable intersections. */
export default function GoBoard({
  size,
  board,
  width,
  marks,
  onPress,
}: {
  size: number
  board: (Color | null)[]
  width: number
  marks?: (i: number) => PointMark
  onPress?: (i: number) => void
}) {
  const step = width / size
  const half = step / 2
  const line = Math.max(1, Math.round(step / 28))
  return (
    <View style={[styles.wood, { width, height: width }]}>
      {[...Array(size).keys()].map((k) => (
        <View key={`h${k}`} style={[styles.line, { left: half, right: half, top: half + k * step - line / 2, height: line }]} />
      ))}
      {[...Array(size).keys()].map((k) => (
        <View key={`v${k}`} style={[styles.line, { top: half, bottom: half, left: half + k * step - line / 2, width: line }]} />
      ))}
      {starPoints(size).map((i) => {
        const r = Math.max(2.5, step * 0.09)
        return (
          <View
            key={`s${i}`}
            style={[styles.star, { width: r * 2, height: r * 2, borderRadius: r, left: half + (i % size) * step - r, top: half + Math.floor(i / size) * step - r }]}
          />
        )
      })}
      {board.map((stone, i) => {
        const m = marks?.(i) ?? {}
        const x = (i % size) * step
        const y = Math.floor(i / size) * step
        const color = stone ?? m.ghost
        const d = step * 0.92
        return (
          <Pressable
            key={i}
            disabled={!onPress}
            onPress={() => onPress?.(i)}
            accessibilityLabel={`point ${i}`}
            style={{ position: 'absolute', left: x, top: y, width: step, height: step, alignItems: 'center', justifyContent: 'center' }}
          >
            {color !== undefined && color !== null && (
              <View
                style={[
                  styles.stone,
                  { width: d, height: d, borderRadius: d, backgroundColor: STONE[color] },
                  color === 1 && styles.whiteStone,
                  stone === null && { opacity: 0.45 },
                  m.dead && { opacity: 0.35 },
                ]}
              >
                {m.last && <View style={[styles.lastRing, { width: d * 0.42, height: d * 0.42, borderRadius: d, borderColor: color === 0 ? '#fff' : '#1C1C1C' }]} />}
              </View>
            )}
            {m.territory !== undefined && m.territory !== null && (stone === null || m.dead) && (
              <View style={[styles.territory, { width: step * 0.32, height: step * 0.32, backgroundColor: STONE[m.territory] }, m.territory === 1 && styles.whiteStone]} />
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  wood: { backgroundColor: '#DCB36B', borderRadius: 6 },
  line: { position: 'absolute', backgroundColor: '#4A3518' },
  star: { position: 'absolute', backgroundColor: '#4A3518' },
  stone: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 1.5,
    shadowOffset: { width: 0.5, height: 1.5 },
    elevation: 2,
  },
  whiteStone: { borderWidth: 0.5, borderColor: '#9A9A90' },
  lastRing: { borderWidth: 2 },
  territory: { position: 'absolute', borderRadius: 2 },
})
