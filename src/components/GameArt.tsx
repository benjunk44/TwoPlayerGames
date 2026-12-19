import { StyleSheet, Text, View } from 'react-native'
import type { GameKind } from '../games'
import { colors } from '../lib/theme'

/** Small square illustration for each game. */
export default function GameArt({ kind }: { kind: GameKind }) {
  if (kind === 'word') {
    return (
      <View style={styles.art}>
        <View style={styles.tile}>
          <Text style={styles.tileLetter}>W</Text>
        </View>
      </View>
    )
  }
  if (kind === 'checkers') {
    return (
      <View style={styles.art}>
        <View style={styles.checker}>
          <View style={styles.checkerRing} />
        </View>
      </View>
    )
  }
  if (kind === 'four') {
    return (
      <View style={[styles.art, { backgroundColor: '#2456A6' }]}>
        <View style={styles.discGrid}>
          {['#D63A3A', '#F2B705', '#F2B705', '#D63A3A'].map((c, i) => (
            <View key={i} style={[styles.disc, { backgroundColor: c }]} />
          ))}
        </View>
      </View>
    )
  }
  if (kind === 'rummy') {
    return (
      <View style={[styles.art, { backgroundColor: '#1F6B4A' }]}>
        <View style={styles.miniCard}>
          <Text style={{ color: '#C62828', fontWeight: '900', fontSize: 15 }}>A♥</Text>
        </View>
      </View>
    )
  }
  if (kind === 'highland') {
    return (
      <View style={[styles.art, { backgroundColor: '#4A5D6E' }]}>
        <Text style={{ fontSize: 32 }}>🏔️</Text>
      </View>
    )
  }
  if (kind === 'caljo') {
    return (
      <View style={[styles.art, { backgroundColor: '#3B3355' }]}>
        <View style={styles.discGrid}>
          {[['#4FA3A5', '0'], ['#E0A42B', '7'], ['#6C4FB0', '-2'], ['#D2553F', '11']].map(([c, v], i) => (
            <View key={i} style={{ width: 20, height: 20, borderRadius: 4, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>{v}</Text>
            </View>
          ))}
        </View>
      </View>
    )
  }
  if (kind === 'twentytwo') {
    return (
      <View style={[styles.art, { backgroundColor: '#7A2E3A' }]}>
        <View style={styles.miniCard}>
          <Text style={{ color: '#1E1E1E', fontWeight: '900', fontSize: 15 }}>22</Text>
        </View>
      </View>
    )
  }
  if (kind === 'battle') {
    return (
      <View style={[styles.art, { backgroundColor: '#1B6A8A' }]}>
        <Text style={{ fontSize: 34 }}>⚓</Text>
      </View>
    )
  }
  return (
    <View style={[styles.art, { backgroundColor: '#DCB36B' }]}>
      <View style={styles.discGrid}>
        {['#1C1C1C', '#F7F6F0', '#F7F6F0', '#1C1C1C'].map((c, i) => (
          <View key={i} style={[styles.disc, { backgroundColor: c }]} />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  art: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 40, height: 40, borderRadius: 6, backgroundColor: colors.tile, borderBottomWidth: 4, borderColor: colors.tileBorder, alignItems: 'center', justifyContent: 'center' },
  tileLetter: { fontSize: 22, fontWeight: '800', color: colors.tileText },
  checker: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#C0392B', borderBottomWidth: 4, borderColor: '#7E2419', alignItems: 'center', justifyContent: 'center' },
  miniCard: { width: 34, height: 46, borderRadius: 5, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] },
  discGrid: { width: 44, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  disc: { width: 20, height: 20, borderRadius: 10 },
  checkerRing: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#E57A6E' },
})
