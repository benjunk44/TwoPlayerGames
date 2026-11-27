import { forwardRef } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { BLANK, letterPoints } from '../../games/word/rules'
import type { WordTheme } from '../../games/word/themes'
import DragTile, { type DragHandlers } from './DragTile'

export interface RackSlot {
  slot: number
  letter: string
}

export const RACK_TILE = 44
export const RACK_GAP = 6

interface Props {
  tiles: RackSlot[]
  selected: Set<number>
  dragging: number | null
  theme: WordTheme
  drag: (slot: number) => DragHandlers
  disabled?: boolean
}

/** The player's tiles. The inner row is measured by the parent to work out drop positions. */
const Rack = forwardRef<View, Props>(function Rack({ tiles, selected, dragging, theme, drag, disabled }, ref) {
  return (
    <View style={styles.rack}>
      <View ref={ref} style={styles.row} collapsable={false}>
        {tiles.map(({ slot, letter }) => (
          <DragTile
            key={slot}
            handlers={drag(slot)}
            disabled={disabled}
            style={[
              styles.tile,
              { backgroundColor: theme.tile, borderColor: theme.tileEdge },
              selected.has(slot) && [styles.selected, { borderColor: theme.pendingEdge }],
              dragging === slot && { opacity: 0.25 },
            ]}
          >
            <Text
              style={[styles.letter, { color: theme.tileText }]}
              accessibilityLabel={letter === BLANK ? 'blank tile' : `tile ${letter}`}
            >
              {letter === BLANK ? ' ' : letter}
            </Text>
            {letter !== BLANK && <Text style={[styles.points, { color: theme.tileText }]}>{letterPoints(letter)}</Text>}
          </DragTile>
        ))}
        {tiles.length === 0 && <Text style={[styles.empty, { color: theme.textMuted }]}>Rack empty</Text>}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  rack: { alignItems: 'center', minHeight: 60, paddingVertical: 6 },
  row: { flexDirection: 'row', gap: RACK_GAP },
  tile: {
    width: RACK_TILE,
    height: 48,
    borderRadius: 6,
    borderBottomWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { transform: [{ translateY: -8 }], borderWidth: 2, borderBottomWidth: 4 },
  letter: { fontSize: 24, fontWeight: '800' },
  points: { position: 'absolute', right: 4, bottom: 2, fontSize: 11, fontWeight: '600' },
  empty: { alignSelf: 'center', paddingVertical: 14 },
})

export default Rack
