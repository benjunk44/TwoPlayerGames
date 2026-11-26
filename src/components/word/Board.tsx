import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { BOARD_SIZE, BONUS_SQUARES, letterPoints, type Bonus } from '../../games/word/rules'
import type { BoardTile } from '../../games/word/engine'
import { colors } from '../../lib/theme'

const BONUS_LABEL: Record<Exclude<Bonus, null>, string> = {
  TW: '3W',
  DW: '2W',
  TL: '3L',
  DL: '2L',
  START: '★',
}

interface Props {
  board: (BoardTile | null)[]
  pending: Map<number, BoardTile>
  highlight: Set<number>
  cellSize: number
  onPressSquare: (index: number) => void
}

function Board({ board, pending, highlight, cellSize, onPressSquare }: Props) {
  const size = cellSize * BOARD_SIZE
  return (
    <View style={[styles.frame, { width: size + 4, height: size + 4 }]}>
      <View style={styles.grid}>
        {board.map((placed, i) => {
          const pendingTile = pending.get(i)
          const tile = placed ?? pendingTile ?? null
          return (
            <Square
              key={i}
              index={i}
              tile={tile}
              isPending={!!pendingTile}
              isHighlighted={highlight.has(i)}
              bonus={BONUS_SQUARES[i]}
              size={cellSize}
              onPress={onPressSquare}
            />
          )
        })}
      </View>
    </View>
  )
}

interface SquareProps {
  index: number
  tile: BoardTile | null
  isPending: boolean
  isHighlighted: boolean
  bonus: Bonus
  size: number
  onPress: (index: number) => void
}

const Square = memo(function Square({ index, tile, isPending, isHighlighted, bonus, size, onPress }: SquareProps) {
  const base = { width: size, height: size }
  if (tile) {
    return (
      <Pressable onPress={() => onPress(index)} style={[base, styles.cell]}>
        <View
          style={[
            styles.tile,
            isPending && styles.tilePending,
            isHighlighted && styles.tileHighlight,
          ]}
        >
          <Text style={[styles.tileLetter, { fontSize: size * 0.58 }, tile.blank && styles.blankLetter]}>
            {tile.letter}
          </Text>
          {!tile.blank && size >= 22 && (
            <Text style={[styles.tilePoints, { fontSize: size * 0.26 }]}>{letterPoints(tile.letter)}</Text>
          )}
        </View>
      </Pressable>
    )
  }
  return (
    <Pressable
      onPress={() => onPress(index)}
      style={[base, styles.cell, styles.square, bonus && { backgroundColor: colors.bonus[bonus] }]}
    >
      {bonus && (
        <Text
          style={[
            styles.bonusLabel,
            { fontSize: bonus === 'START' ? size * 0.55 : size * 0.32 },
            (bonus === 'TW' || bonus === 'TL') && { color: '#fff' },
          ]}
        >
          {BONUS_LABEL[bonus]}
        </Text>
      )}
    </Pressable>
  )
})

const styles = StyleSheet.create({
  frame: { backgroundColor: colors.boardFrame, padding: 2, borderRadius: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { padding: 1 },
  square: {
    backgroundColor: colors.square,
    borderWidth: 0.5,
    borderColor: colors.boardFrame,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusLabel: { color: colors.text, fontWeight: '700', opacity: 0.85 },
  tile: {
    flex: 1,
    backgroundColor: colors.tile,
    borderRadius: 3,
    borderBottomWidth: 2,
    borderColor: colors.tileBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tilePending: { backgroundColor: colors.tilePending, borderColor: colors.accent, borderWidth: 1.5 },
  tileHighlight: { borderColor: colors.lastMove, borderWidth: 1.5 },
  tileLetter: { color: colors.tileText, fontWeight: '800' },
  blankLetter: { color: colors.accent },
  tilePoints: { position: 'absolute', right: 1, bottom: 0, color: colors.tileText, fontWeight: '600' },
})

export default memo(Board)
