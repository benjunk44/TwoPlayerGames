import { Pressable, StyleSheet, Text, View } from 'react-native'
import { BLANK, letterPoints } from '../../games/word/rules'
import { colors } from '../../lib/theme'

export interface RackSlot {
  slot: number
  letter: string
}

interface Props {
  tiles: RackSlot[]
  selected: Set<number>
  onPressTile: (slot: number) => void
  hidden?: boolean
}

export default function Rack({ tiles, selected, onPressTile, hidden }: Props) {
  return (
    <View style={styles.rack}>
      {tiles.map(({ slot, letter }) => {
        const isSelected = selected.has(slot)
        return (
          <Pressable
            key={slot}
            onPress={() => onPressTile(slot)}
            style={[styles.tile, isSelected && styles.selected]}
            accessibilityLabel={letter === BLANK ? 'blank tile' : `tile ${letter}`}
          >
            <Text style={styles.letter}>{hidden ? '' : letter === BLANK ? '' : letter}</Text>
            {!hidden && letter !== BLANK && <Text style={styles.points}>{letterPoints(letter)}</Text>}
          </Pressable>
        )
      })}
      {tiles.length === 0 && <Text style={styles.empty}>Rack empty</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  rack: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    minHeight: 52,
    paddingVertical: 6,
  },
  tile: {
    width: 44,
    height: 48,
    backgroundColor: colors.tile,
    borderRadius: 6,
    borderBottomWidth: 4,
    borderColor: colors.tileBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { transform: [{ translateY: -8 }], borderColor: colors.accent, borderWidth: 2, borderBottomWidth: 4 },
  letter: { fontSize: 24, fontWeight: '800', color: colors.tileText },
  points: { position: 'absolute', right: 4, bottom: 2, fontSize: 11, fontWeight: '600', color: colors.tileText },
  empty: { color: colors.textMuted, alignSelf: 'center' },
})
