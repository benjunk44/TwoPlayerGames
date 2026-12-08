import { forwardRef, memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { BOARD_SIZE, BONUS_SQUARES, letterPoints, type Bonus } from '../../games/word/rules'
import type { BoardTile } from '../../games/word/engine'
import { mix, type WordTheme } from '../../games/word/themes'
import DragTile, { type DragHandlers } from './DragTile'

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
  soft?: Set<number> // the other player's previous word, shown in a softer highlight
  hover: number | null
  hidden: number | null // pending square whose tile is currently being dragged
  picked?: number | null // placed tile that's been tapped (to move it)
  cellSize: number
  theme: WordTheme
  onPressSquare: (index: number) => void
  pendingDrag: (index: number) => DragHandlers
}

const Board = forwardRef<View, Props>(function Board(
  { board, pending, highlight, soft, hover, hidden, picked, cellSize, theme, onPressSquare, pendingDrag },
  ref,
) {
  const size = cellSize * BOARD_SIZE
  return (
    <View style={[styles.frame, { width: size + 4, height: size + 4, backgroundColor: theme.boardFrame }]}>
      <View ref={ref} style={styles.grid} collapsable={false}>
        {board.map((placed, i) => {
          const pendingTile = pending.get(i)
          return (
            <Square
              key={i}
              index={i}
              tile={placed ?? pendingTile ?? null}
              isPending={!!pendingTile}
              isHighlighted={highlight.has(i)}
              isSoft={!!soft?.has(i)}
              isHover={hover === i}
              isDimmed={hidden === i}
              isPicked={picked === i}
              bonus={BONUS_SQUARES[i]}
              size={cellSize}
              theme={theme}
              onPress={onPressSquare}
              drag={pendingTile ? pendingDrag(i) : undefined}
            />
          )
        })}
      </View>
    </View>
  )
})

interface SquareProps {
  index: number
  tile: BoardTile | null
  isPending: boolean
  isHighlighted: boolean
  isSoft?: boolean
  isHover: boolean
  isDimmed: boolean
  isPicked?: boolean
  bonus: Bonus
  size: number
  theme: WordTheme
  onPress: (index: number) => void
  drag?: DragHandlers
}

export function TileFace({
  tile,
  size,
  theme,
  pending,
  highlighted,
  soft,
}: {
  tile: BoardTile
  size: number
  theme: WordTheme
  pending?: boolean
  highlighted?: boolean
  soft?: boolean
}) {
  return (
    <View
      style={[
        styles.tile,
        { backgroundColor: theme.tile, borderColor: theme.tileEdge },
        pending && { backgroundColor: theme.tilePending, borderColor: theme.pendingEdge, borderWidth: 1.5 },
        soft && !highlighted && { backgroundColor: mix(theme.tile, theme.lastMoveTile, 0.4), borderColor: mix(theme.tileEdge, theme.lastMove, 0.5) },
        highlighted && { backgroundColor: theme.lastMoveTile, borderColor: theme.lastMove, borderWidth: 1.5, borderBottomWidth: 2.5 },
      ]}
    >
      <Text style={[styles.tileLetter, { fontSize: size * 0.58, color: tile.blank ? theme.blankText : theme.tileText }]}>
        {tile.letter}
      </Text>
      {!tile.blank && size >= 22 && (
        <Text style={[styles.tilePoints, { fontSize: size * 0.26, color: theme.tileText }]}>{letterPoints(tile.letter)}</Text>
      )}
    </View>
  )
}

const Square = memo(function Square({
  index,
  tile,
  isPending,
  isHighlighted,
  isSoft,
  isHover,
  isDimmed,
  isPicked,
  bonus,
  size,
  theme,
  onPress,
  drag,
}: SquareProps) {
  const base = { width: size, height: size }
  if (tile && drag) {
    return (
      <DragTile handlers={drag} style={[base, styles.cell, isDimmed && { opacity: 0.25 }]}>
        <TileFace tile={tile} size={size} theme={theme} pending />
        {(isPicked || isHover) && <View pointerEvents="none" style={[styles.pickedRing, { borderColor: theme.lastMove }]} />}
      </DragTile>
    )
  }
  if (tile) {
    return (
      <Pressable onPress={() => onPress(index)} style={[base, styles.cell]}>
        <TileFace tile={tile} size={size} theme={theme} pending={isPending} highlighted={isHighlighted} soft={isSoft} />
      </Pressable>
    )
  }
  return (
    <Pressable
      onPress={() => onPress(index)}
      style={[
        base,
        styles.cell,
        styles.square,
        { backgroundColor: bonus ? theme.bonus[bonus] : theme.square, borderColor: theme.squareLine },
        isHover && { borderColor: theme.pendingEdge, borderWidth: 2 },
      ]}
    >
      {bonus && (
        <Text style={[styles.bonusLabel, { fontSize: bonus === 'START' ? size * 0.55 : size * 0.32, color: theme.bonusText[bonus] }]}>
          {BONUS_LABEL[bonus]}
        </Text>
      )}
    </Pressable>
  )
})

const styles = StyleSheet.create({
  frame: { padding: 2, borderRadius: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { padding: 1 },
  square: { borderWidth: 0.5, alignItems: 'center', justifyContent: 'center' },
  bonusLabel: { fontWeight: '700' },
  tile: {
    flex: 1,
    borderRadius: 3,
    borderBottomWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLetter: { fontWeight: '800' },
  pickedRing: { position: 'absolute', top: -1, left: -1, right: -1, bottom: -1, borderWidth: 3, borderRadius: 4 },
  tilePoints: { position: 'absolute', right: 1, bottom: 0, fontWeight: '600' },
})

export default memo(Board)
