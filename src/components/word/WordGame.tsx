import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import Board, { TileFace } from './Board'
import Rack, { RACK_GAP, RACK_TILE, type RackSlot } from './Rack'
import type { DragHandlers } from './DragTile'
import { useBoardZoom } from './useBoardZoom'
import { useNewMoves } from '../useNewMoves'
import MoveToast from '../MoveToast'
import GameOverSummary from '../GameOverSummary'
import { playSound, preloadSounds } from '../../lib/sounds'
import {
  evaluatePlay,
  type BoardTile,
  type Move,
  type MoveRecord,
  type Placement,
  type PlayerIndex,
  type WordGameState,
} from '../../games/word/engine'
import { isWord } from '../../games/word/dictionary'
import { BLANK, BOARD_SIZE, RACK_SIZE, TILE_SET } from '../../games/word/rules'
import { THEMES, THEME_ORDER, type WordTheme } from '../../games/word/themes'
import { useWordTheme } from '../../lib/WordThemeContext'
import type { Game } from '../../lib/games'

interface Props {
  game: Game
  /** The signed-in player's seat for online games; null for pass-and-play (acts as whoever's turn it is). */
  me: PlayerIndex | null
  onMove: (move: Move) => Promise<void>
  onRematch: () => void
}

interface Pending extends Placement {
  slot: number
}

type DragSource = { from: 'rack'; slot: number } | { from: 'board'; index: number; slot: number }

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const GHOST = 46 // size of the tile that follows your finger
const LIFT = 44 // the dragged tile floats this far above the finger so you can see where it goes

function measure(view: View | null): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!view) return resolve(null)
    view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }))
  })
}

export default function WordGame({ game, me, onMove, onRematch }: Props) {
  const { theme, setTheme } = useWordTheme()
  const styles = useMemo(() => makeStyles(theme), [theme])

  const state = game.state as WordGameState
  const { playerNames } = game
  const names = [playerNames[0], playerNames[1] ?? 'Opponent']
  const actor: PlayerIndex = me ?? state.turn
  const isLocal = me === null
  const myTurn = state.status === 'active' && state.turn === actor
  const rack = state.racks[actor]

  const [order, setOrder] = useState<number[]>(() => restoreOrder(game.id, actor, rack))
  useEffect(() => {
    savedOrders.set(`${game.id}:${actor}`, order.filter((i) => i < rack.length).map((i) => rack[i]))
  }, [order]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pending, setPending] = useState<Pending[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [picked, setPicked] = useState<number | null>(null) // board square of a placed tile that's been tapped
  const [swapMode, setSwapMode] = useState(false)
  const [swapSel, setSwapSel] = useState<Set<number>>(new Set())
  const [blankAt, setBlankAt] = useState<{ slot: number; index: number; replacing?: number } | null>(null)
  const [confirm, setConfirm] = useState<'pass' | 'resign' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [themeOpen, setThemeOpen] = useState(false)
  const [revealed, setRevealed] = useState(!isLocal || state.status !== 'active')

  // ----- drag state -----
  const [drag, setDrag] = useState<DragSource | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const ghost = useRef(new Animated.ValueXY({ x: -999, y: -999 })).current
  const rootRef = useRef<View>(null)
  const boardRef = useRef<View>(null)
  const rackRef = useRef<View>(null)
  const rects = useRef<{ root: Rect | null; board: Rect | null; rack: Rect | null; viewport: Rect | null }>({
    root: null,
    board: null,
    rack: null,
    viewport: null,
  })
  const lastTap = useRef<{ index: number; at: number } | null>(null)

  const { width } = useWindowDimensions()
  const boardWidth = Math.min(width, 560) - 16
  const baseCell = Math.floor((boardWidth - 4) / BOARD_SIZE)
  const zoom = useBoardZoom(baseCell)
  const cellSize = zoom.cellSize

  const usedSlots = new Set(pending.map((p) => p.slot))
  const rackTiles: RackSlot[] = order
    .filter((slot) => slot < rack.length && !usedSlots.has(slot))
    .map((slot) => ({ slot, letter: rack[slot] }))

  const pendingMap = useMemo(
    () => new Map<number, BoardTile>(pending.map((p) => [p.index, { letter: p.letter, blank: p.blank }])),
    [pending],
  )

  const lastMove = [...state.history].reverse().find((h) => h.type !== 'resign')
  const highlight = useMemo(() => new Set(lastMove?.type === 'play' ? (lastMove.indices ?? []) : []), [lastMove])
  // The other player's most recent word, in a softer highlight.
  const prevPlay = lastMove ? [...state.history].reverse().find((h) => h.type === 'play' && h.player !== lastMove.player) : undefined
  const soft = useMemo(() => new Set(prevPlay?.indices ?? []), [prevPlay])

  // New moves since this screen was last shown: sound + (online) "your turn" pop-up.
  const prevCount = useNewMoves(game.id, state.history.length)
  const newest = prevCount !== null ? state.history[state.history.length - 1] : undefined
  const [toast] = useState(() =>
    newest && !isLocal && myTurn && newest.player !== actor ? `${describe(newest, names)}.` : null,
  )
  const [showTiles, setShowTiles] = useState(false)
  useEffect(() => {
    preloadSounds(['click', 'chime', 'fanfare'])
    if (!newest) return
    if (state.status === 'finished') playSound('fanfare')
    else if (newest.type === 'play') playSound((newest.indices?.length ?? 0) >= RACK_SIZE ? 'fanfare' : 'chime')
    else playSound('click')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const preview = useMemo(
    () => (pending.length > 0 ? evaluatePlay(state, actor, pending, isWord) : null),
    [pending, state, actor],
  )

  const isFree = (index: number) => !state.board[index] && !pending.some((p) => p.index === index)

  // ----- placing tiles -----

  function placeFromRack(slot: number, index: number) {
    if (!myTurn || !isFree(index)) return
    const letter = rack[slot]
    if (letter === BLANK) {
      setBlankAt({ slot, index })
      return
    }
    setPending((prev) => [...prev, { slot, index, letter, blank: false }])
    playSound('click')
    setSelected(null)
    setError(null)
  }

  function movePending(from: number, to: number) {
    if (from === to) return
    if (pending.some((p) => p.index === to)) {
      // Dropped on another placed tile: swap the two.
      setPending((prev) => prev.map((p) => (p.index === from ? { ...p, index: to } : p.index === to ? { ...p, index: from } : p)))
      return
    }
    if (!isFree(to)) return
    setPending((prev) => prev.map((p) => (p.index === from ? { ...p, index: to } : p)))
  }

  /** Put rack tile `slot` on a square that holds a placed tile, sending that tile back to the rack. */
  function replacePending(index: number, slot: number) {
    const letter = rack[slot]
    if (letter === BLANK) {
      setBlankAt({ slot, index, replacing: index })
      return
    }
    setPending((prev) => [...prev.filter((p) => p.index !== index), { slot, index, letter, blank: false }])
  }

  function returnPending(index: number) {
    setPending((prev) => prev.filter((p) => p.index !== index))
  }

  /** Moves `slot` to position `pos` among the tiles currently visible on the rack. */
  function reorder(slot: number, pos: number) {
    setOrder((prev) => {
      const without = prev.filter((s) => s !== slot)
      const visible = without.filter((s) => s < rack.length && (!usedSlots.has(s) || s === slot))
      const target = visible[pos]
      const at = target === undefined ? without.length : without.indexOf(target)
      return [...without.slice(0, at), slot, ...without.slice(at)]
    })
  }

  // ----- tapping (still works alongside dragging) -----

  function pressRackTile(slot: number) {
    setConfirm(null)
    setError(null)
    if (!myTurn) return
    if (swapMode) {
      const next = new Set(swapSel)
      if (next.has(slot)) next.delete(slot)
      else next.add(slot)
      setSwapSel(next)
      return
    }
    if (picked !== null) {
      // A placed tile is picked up: swap it with this rack tile.
      replacePending(picked, slot)
      setPicked(null)
      return
    }
    setSelected(selected === slot ? null : slot)
  }

  function pressSquare(index: number) {
    if (!myTurn || swapMode) return
    setConfirm(null)
    setError(null)
    const placedHere = pending.some((p) => p.index === index)

    if (picked !== null) {
      if (index === picked) returnPending(index) // tapped it again: back to the rack
      else movePending(picked, index) // move to an empty square, or swap with another placed tile
      setPicked(null)
      return
    }
    if (placedHere) {
      if (selected !== null) {
        replacePending(index, selected)
        setSelected(null)
      } else {
        setPicked(index)
      }
      return
    }
    if (selected !== null) {
      placeFromRack(selected, index)
      return
    }
    checkDoubleTap(index)
  }

  /** Double-tapping the board zooms in on that spot (or back out). */
  function checkDoubleTap(index: number) {
    const now = Date.now()
    const last = lastTap.current
    const near =
      last &&
      Math.abs((last.index % BOARD_SIZE) - (index % BOARD_SIZE)) <= 1 &&
      Math.abs(Math.floor(last.index / BOARD_SIZE) - Math.floor(index / BOARD_SIZE)) <= 1
    if (last && near && now - last.at < 350) {
      lastTap.current = null
      zoom.toggleAt(index)
    } else {
      lastTap.current = { index, at: now }
    }
  }

  // ----- dragging -----

  function boardIndexAt(x: number, y: number): number | null {
    const b = rects.current.board
    const v = rects.current.viewport
    if (!b) return null
    // Only squares currently visible in the (possibly zoomed) board window count.
    if (v && (x < v.x || y < v.y || x > v.x + v.width || y > v.y + v.height)) return null
    const cell = b.width / BOARD_SIZE
    const col = Math.floor((x - b.x) / cell)
    const row = Math.floor((y - b.y) / cell)
    if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) return null
    return row * BOARD_SIZE + col
  }

  function rackPositionAt(x: number, y: number): number | null {
    const r = rects.current.rack
    if (!r) return null
    if (y < r.y - 30 || y > r.y + r.height + 30 || x < r.x - 40 || x > r.x + r.width + 40) return null
    return Math.max(0, Math.floor((x - r.x) / (RACK_TILE + RACK_GAP)))
  }

  function moveGhost(x: number, y: number) {
    const root = rects.current.root
    if (!root) return
    ghost.setValue({ x: x - root.x - GHOST / 2, y: y - root.y - GHOST / 2 - LIFT })
    const idx = boardIndexAt(x, y - LIFT)
    const swapTarget = drag?.from === 'board' && idx !== null && idx !== drag.index && pending.some((p) => p.index === idx)
    const next = idx !== null && myTurn && (isFree(idx) || swapTarget) ? idx : null
    setHover((h) => (h === next ? h : next))
  }

  function startDrag(source: DragSource, x: number, y: number) {
    setDrag(source)
    setSelected(null)
    setPicked(null)
    setConfirm(null)
    setError(null)
    Promise.all([
      measure(rootRef.current),
      measure(boardRef.current),
      measure(rackRef.current),
      measure(zoom.viewportRef.current),
    ]).then(([root, board, rackRect, viewport]) => {
      rects.current = { root, board, rack: rackRect, viewport }
      moveGhost(x, y)
    })
  }

  function endDrag(x: number, y: number) {
    const source = drag
    setDrag(null)
    setHover(null)
    ghost.setValue({ x: -999, y: -999 })
    if (!source) return
    const idx = boardIndexAt(x, y - LIFT)
    const rackPos = rackPositionAt(x, y)

    if (source.from === 'rack') {
      if (idx !== null) placeFromRack(source.slot, idx)
      else if (rackPos !== null) reorder(source.slot, rackPos)
      return
    }
    // Dragging a tile already placed this turn.
    if (idx !== null) {
      if (idx !== source.index) movePending(source.index, idx)
      return
    }
    returnPending(source.index)
    if (rackPos !== null) reorder(source.slot, rackPos)
  }

  function cancelDrag() {
    setDrag(null)
    setHover(null)
    ghost.setValue({ x: -999, y: -999 })
  }

  const rackDrag = (slot: number): DragHandlers => ({
    onDragStart: (x, y) => {
      if (!swapMode) startDrag({ from: 'rack', slot }, x, y)
    },
    onDragMove: moveGhost,
    onDragEnd: endDrag,
    onDragCancel: cancelDrag,
    onTap: () => pressRackTile(slot),
  })

  const pendingDrag = (index: number): DragHandlers => ({
    onDragStart: (x, y) => {
      const p = pending.find((q) => q.index === index)
      if (p) startDrag({ from: 'board', index, slot: p.slot }, x, y)
    },
    onDragMove: moveGhost,
    onDragEnd: endDrag,
    onDragCancel: cancelDrag,
    onTap: () => pressSquare(index),
  })

  const dragTile: BoardTile | null = drag
    ? drag.from === 'rack'
      ? { letter: rack[drag.slot] === BLANK ? ' ' : rack[drag.slot], blank: rack[drag.slot] === BLANK }
      : (pendingMap.get(drag.index) ?? null)
    : null

  // ----- actions -----

  function chooseBlankLetter(letter: string) {
    if (!blankAt) return
    setPending((prev) => [
      ...prev.filter((p) => p.index !== blankAt.replacing),
      { slot: blankAt.slot, index: blankAt.index, letter, blank: true },
    ])
    setBlankAt(null)
    setSelected(null)
  }

  function shuffle() {
    const next = [...order]
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[next[i], next[j]] = [next[j], next[i]]
    }
    setOrder(next)
  }

  async function send(move: Move) {
    setBusy(true)
    setError(null)
    try {
      await onMove(move)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function play() {
    if (!preview) return
    if (!preview.ok) {
      setError(preview.error)
      return
    }
    void send({ type: 'play', placements: pending.map(({ index, letter, blank }) => ({ index, letter, blank })) })
  }

  function confirmSwap() {
    if (swapSel.size === 0) return
    void send({ type: 'exchange', tiles: [...swapSel].map((s) => rack[s]) })
  }

  function pressPass() {
    if (confirm !== 'pass') return setConfirm('pass')
    void send({ type: 'pass' })
  }

  function pressResign() {
    if (confirm !== 'resign') return setConfirm('resign')
    void send({ type: 'resign' })
  }

  const statusBar = <StatusBar style={theme.dark ? 'light' : 'dark'} />

  // ----- pass-and-play handoff screen -----
  if (!revealed) {
    return (
      <View style={styles.handoff}>
        {statusBar}
        <Text style={styles.handoffTitle}>{names[state.turn]}'s turn</Text>
        <Text style={styles.handoffSub}>
          Pass the phone to {names[state.turn]}.{'\n'}Tiles stay hidden until they tap below.
        </Text>
        {lastMove && <Text style={styles.handoffSub}>{describe(lastMove, names)}</Text>}
        <Pressable style={[styles.button, styles.primary, { paddingHorizontal: 32 }]} onPress={() => setRevealed(true)}>
          <Text style={styles.primaryText}>Show my tiles</Text>
        </Pressable>
      </View>
    )
  }

  const boardView = (
    <Board
      ref={boardRef}
      board={state.board}
      pending={pendingMap}
      highlight={highlight}
      soft={soft}
      hover={hover}
      hidden={drag?.from === 'board' ? drag.index : null}
      picked={picked}
      cellSize={cellSize}
      theme={theme}
      onPressSquare={pressSquare}
      pendingDrag={pendingDrag}
    />
  )

  let message: ReactNode
  if (state.status === 'finished') message = <Text style={styles.finished}>{finishedText(state, names)}</Text>
  else if (error) message = <Text style={styles.error}>{error}</Text>
  else if (swapMode) message = <Text style={styles.hint}>Tap tiles to swap, then Swap.</Text>
  else if (picked !== null)
    message = <Text style={styles.hint}>Tap a square to move it, another tile to swap, or the same tile to take it back.</Text>
  else if (preview?.ok)
    message = (
      <Text style={styles.previewOk}>
        ✓ {preview.words.map((w) => `${w.word} ${w.score}${w.multiplier > 1 ? ` (${w.multiplier}W)` : ''}`).join(' + ')}
        {preview.bonus ? ' + 50 (all 7 tiles)' : ''}
        {preview.words.length > 1 || preview.bonus ? ` = ${preview.score} pts` : ' pts'}
      </Text>
    )
  else if (preview) message = <Text style={preview.invalidWords ? styles.invalid : styles.hint}>{preview.invalidWords ? '✗ ' : ''}{preview.error}</Text>
  else if (myTurn) message = <Text style={styles.hint}>Drag tiles onto the board.</Text>
  else message = <Text style={styles.hint}>Waiting for {names[state.turn]}…</Text>

  return (
    <View ref={rootRef} style={styles.container} collapsable={false}>
      {statusBar}
      {/* Scoreboard */}
      <View style={styles.scores}>
        {[0, 1].map((p) => (
          <View key={p} style={[styles.scoreCard, state.status === 'active' && state.turn === p && styles.scoreCardActive]}>
            <Text style={styles.scoreName} numberOfLines={1}>
              {names[p]}
              {!isLocal && p === me ? ' (you)' : ''}
            </Text>
            <Text style={styles.scoreValue}>{state.scores[p]}</Text>
          </View>
        ))}
      </View>

      <View style={styles.statusRow}>
        <Text style={styles.statusText} numberOfLines={1}>
          {lastMove ? describe(lastMove, names) : `${names[state.turn]} goes first`}
        </Text>
        <Pressable onPress={() => setShowTiles(true)} accessibilityLabel="tiles left" hitSlop={8}>
          <Text style={[styles.statusText, styles.bagLink]}>{state.bag.length} in bag ›</Text>
        </Pressable>
      </View>

      {/* Board */}
      <View
        ref={zoom.viewportRef}
        collapsable={false}
        style={[styles.boardArea, { width: zoom.viewportSize, height: zoom.viewportSize }]}
        {...zoom.touchHandlers}
      >
        <ScrollView
          ref={zoom.vScrollRef}
          scrollEnabled={zoom.zoomed && !drag}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => zoom.onScrollY(e.nativeEvent.contentOffset.y)}
        >
          <ScrollView
            ref={zoom.hScrollRef}
            horizontal
            scrollEnabled={zoom.zoomed && !drag}
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => zoom.onScrollX(e.nativeEvent.contentOffset.x)}
          >
            {boardView}
          </ScrollView>
        </ScrollView>
      </View>

      <View style={styles.messageRow}>{message}</View>

      <Rack
        ref={rackRef}
        tiles={rackTiles}
        selected={swapMode ? swapSel : new Set(selected === null ? [] : [selected])}
        dragging={drag?.from === 'rack' ? drag.slot : null}
        theme={theme}
        drag={rackDrag}
      />

      {/* Actions */}
      {state.status === 'finished' ? (
        <View style={styles.actions}>
          <Btn styles={styles} label="Rematch" primary grow onPress={onRematch} />
        </View>
      ) : swapMode ? (
        <View style={styles.actions}>
          <Btn
            styles={styles}
            label="Cancel"
            onPress={() => {
              setSwapMode(false)
              setSwapSel(new Set())
            }}
          />
          <Btn styles={styles} label={`Swap ${swapSel.size || ''}`.trim()} primary grow disabled={busy || swapSel.size === 0} onPress={confirmSwap} />
        </View>
      ) : (
        <View style={styles.actions}>
          <Btn
            styles={styles}
            label={pending.length ? 'Recall' : 'Shuffle'}
            onPress={() => {
              if (pending.length) {
                setPending([])
                setPicked(null)
                setSelected(null)
                setError(null)
              } else shuffle()
            }}
          />
          <Btn
            styles={styles}
            label="Swap"
            disabled={!myTurn || state.bag.length < RACK_SIZE}
            onPress={() => {
              setPending([])
              setSelected(null)
              setSwapMode(true)
            }}
          />
          <Btn styles={styles} label={confirm === 'pass' ? 'Sure?' : 'Pass'} disabled={!myTurn || busy} onPress={pressPass} />
          <Btn
            styles={styles}
            label={busy ? '…' : preview?.ok ? `Play ${preview.score}` : 'Play'}
            primary
            grow
            disabled={!myTurn || busy || pending.length === 0}
            onPress={play}
          />
        </View>
      )}

      <View style={{ flex: 1 }} />

      <View style={styles.footer}>
        <View style={styles.footerSide}>
          <Pressable
            onPress={() => zoom.toggleAt(pending[0]?.index ?? null)}
            style={styles.iconButton}
            accessibilityLabel={zoom.zoomed ? 'Zoom out' : 'Zoom in'}
          >
            <MagnifierIcon minus={zoom.zoomed} color={theme.text} />
          </Pressable>
        </View>
        <Pressable onPress={() => setThemeOpen(true)} style={styles.themeButton}>
          <Text style={styles.themeButtonText}>🎨 Theme</Text>
        </Pressable>
        <View style={[styles.footerSide, { alignItems: 'flex-end' }]}>
          {state.status === 'active' && (
            <Pressable onPress={pressResign}>
              <Text style={[styles.footerLink, confirm === 'resign' && { color: theme.danger }]}>
                {confirm === 'resign' ? 'Tap again' : 'Resign'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* The tile following your finger */}
      {dragTile && (
        <Animated.View
          pointerEvents="none"
          style={[styles.ghost, { transform: ghost.getTranslateTransform() }]}
        >
          <TileFace tile={dragTile} size={GHOST} theme={theme} />
        </Animated.View>
      )}

      <MoveToast text={toast} title="Your turn!" />

      <GameOverSummary
        gameId={game.id}
        show={state.status === 'finished'}
        title={finishedText(state, names)}
        subtitle={state.endReason === 'played-out' ? 'Played out — leftover tiles go to the winner.' : state.endReason === 'scoreless' ? 'Six scoreless turns in a row.' : undefined}
        columns={names}
        rows={summaryRows(state)}
        onRematch={onRematch}
      />

      <Modal visible={showTiles} transparent animationType="fade" onRequestClose={() => setShowTiles(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setShowTiles(false)}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Tiles you haven't seen</Text>
            <Text style={styles.hint}>In the bag or on {isLocal ? 'the other' : 'your opponent’s'} rack — {state.bag.length} in the bag.</Text>
            <View style={styles.letterGrid}>
              {unseenTiles(state, actor).map(([letter, n]) => (
                <View key={letter} style={[styles.letterChoice, { width: 46, height: 46 }, n === 0 && { opacity: 0.25 }]}>
                  <Text style={styles.letterChoiceText}>{letter === BLANK ? '□' : letter}</Text>
                  <Text style={styles.unseenCount}>×{n}</Text>
                </View>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={!!blankAt} transparent animationType="fade" onRequestClose={() => setBlankAt(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Blank tile — pick a letter</Text>
            <View style={styles.letterGrid}>
              {ALPHABET.map((l) => (
                <Pressable key={l} style={styles.letterChoice} onPress={() => chooseBlankLetter(l)}>
                  <Text style={styles.letterChoiceText}>{l}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => setBlankAt(null)}>
              <Text style={styles.footerLink}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={themeOpen} transparent animationType="fade" onRequestClose={() => setThemeOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setThemeOpen(false)}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Board theme</Text>
            <Text style={styles.hint}>Only changes what you see — your opponent keeps their own.</Text>
            <View style={styles.themeGrid}>
              {THEME_ORDER.map((id) => (
                <ThemeSwatch
                  key={id}
                  t={THEMES[id]}
                  active={theme.id === id}
                  onPress={() => {
                    setTheme(id)
                    setThemeOpen(false)
                  }}
                />
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  )
}

// Rack arrangement per game and seat, remembered while the app is open (letters in display order).
const savedOrders = new Map<string, string[]>()

function restoreOrder(gameId: string, seat: number, rack: string[]): number[] {
  const saved = savedOrders.get(`${gameId}:${seat}`)
  if (!saved) return rack.map((_, i) => i)
  const used = new Set<number>()
  const order: number[] = []
  for (const letter of saved) {
    const i = rack.findIndex((l, k) => l === letter && !used.has(k))
    if (i !== -1) {
      used.add(i)
      order.push(i)
    }
  }
  rack.forEach((_, i) => !used.has(i) && order.push(i)) // newly drawn tiles go on the end
  return order
}

/** Letters not on the board or in your rack, with how many of each are still out there. */
function unseenTiles(state: WordGameState, seat: PlayerIndex): [string, number][] {
  const left: Record<string, number> = Object.fromEntries(Object.entries(TILE_SET).map(([l, [n]]) => [l, n]))
  for (const t of state.board) if (t) left[t.blank ? BLANK : t.letter]--
  for (const l of state.racks[seat]) left[l]--
  return Object.keys(TILE_SET).map((l) => [l, Math.max(0, left[l])] as [string, number])
}

function summaryRows(state: WordGameState) {
  const best = ([0, 1] as PlayerIndex[]).map((p) =>
    state.history.filter((h) => h.type === 'play' && h.player === p).reduce<MoveRecord | null>((b, h) => (!b || h.score > b.score ? h : b), null),
  )
  const words = ([0, 1] as PlayerIndex[]).map((p) => state.history.filter((h) => h.type === 'play' && h.player === p).length)
  const leftover = state.racks.map((r) => r.filter((l) => l !== BLANK).reduce((sum, l) => sum + (TILE_SET[l]?.[1] ?? 0), 0))
  return [
    { label: 'Final score', values: state.scores },
    { label: 'Turns played', values: words },
    { label: 'Best play', values: best.map((b) => (b ? `${b.words?.[0] ?? ''} ${b.score}` : '—')) },
    { label: 'Tiles left', values: state.racks.map((r, k) => (r.length ? `${r.map((l) => (l === BLANK ? '□' : l)).join('')} (−${leftover[k]})` : '—')) },
  ]
}

/** A magnifying glass with + or − inside. */
function MagnifierIcon({ minus, color }: { minus: boolean; color: string }) {
  return (
    <View style={{ width: 24, height: 24 }}>
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 17,
          height: 17,
          borderRadius: 9,
          borderWidth: 2,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ position: 'absolute', width: 8, height: 2, backgroundColor: color }} />
        {!minus && <View style={{ position: 'absolute', width: 2, height: 8, backgroundColor: color }} />}
      </View>
      <View
        style={{
          position: 'absolute',
          left: 15,
          top: 13,
          width: 3,
          height: 10,
          borderRadius: 2,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  )
}

function ThemeSwatch({ t, active, onPress }: { t: WordTheme; active: boolean; onPress: () => void }) {
  const cells = ['TW', null, 'DL', null, 'DW', null, 'TL', null, 'START'] as const
  return (
    <Pressable onPress={onPress} style={[swatch.box, { backgroundColor: t.background, borderColor: active ? t.accent : t.border }]}>
      <View style={[swatch.board, { backgroundColor: t.boardFrame }]}>
        {cells.map((b, i) => (
          <View key={i} style={[swatch.cell, { backgroundColor: b ? t.bonus[b] : t.square }]}>
            {i === 3 && (
              <View style={[swatch.tile, { backgroundColor: t.tile, borderColor: t.tileEdge }]}>
                <Text style={[swatch.tileText, { color: t.tileText }]}>A</Text>
              </View>
            )}
          </View>
        ))}
      </View>
      <Text style={[swatch.name, { color: t.text }]}>
        {active ? '✓ ' : ''}
        {t.name}
      </Text>
    </Pressable>
  )
}

const swatch = StyleSheet.create({
  box: { width: 128, padding: 10, borderRadius: 14, borderWidth: 3, alignItems: 'center', gap: 8 },
  board: { width: 78, height: 78, padding: 3, borderRadius: 4, flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 22, height: 22, borderRadius: 3, borderBottomWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontWeight: '800', fontSize: 13 },
  name: { fontWeight: '700', fontSize: 14 },
})

type Styles = ReturnType<typeof makeStyles>

function Btn({
  styles,
  label,
  onPress,
  primary,
  disabled,
  grow,
}: {
  styles: Styles
  label: string
  onPress: () => void
  primary?: boolean
  disabled?: boolean
  grow?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, primary && styles.primary, grow && styles.grow, disabled && styles.disabled]}
    >
      <Text style={primary ? styles.primaryText : styles.buttonText}>{label}</Text>
    </Pressable>
  )
}

function describe(move: MoveRecord, names: string[]): string {
  const who = names[move.player]
  switch (move.type) {
    case 'play':
      return `${who} played ${move.words?.join(', ')} for ${move.score}`
    case 'exchange':
      return `${who} swapped ${move.tileCount} tile${move.tileCount === 1 ? '' : 's'}`
    case 'pass':
      return `${who} passed`
    case 'resign':
      return `${who} resigned`
  }
}

function finishedText(state: WordGameState, names: string[]): string {
  if (state.endReason === 'resigned') {
    const loser = state.winner === 0 ? 1 : 0
    return `${names[loser]} resigned — ${names[state.winner!]} wins!`
  }
  if (state.winner === null) return `It's a tie at ${state.scores[0]}!`
  return `${names[state.winner]} wins ${state.scores[state.winner]}–${state.scores[state.winner === 0 ? 1 : 0]}!`
}

function makeStyles(t: WordTheme) {
  return StyleSheet.create({
    container: { flex: 1, alignItems: 'center', paddingHorizontal: 8, gap: 6, backgroundColor: t.background },
    scores: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', maxWidth: 560, width: '100%', alignItems: 'stretch' },
    scoreCard: {
      flex: 1,
      backgroundColor: t.surface,
      borderRadius: 12,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    scoreCardActive: { borderColor: t.accent },
    scoreName: { color: t.textMuted, fontSize: 13, fontWeight: '600' },
    scoreValue: { color: t.text, fontSize: 26, fontWeight: '800' },
    statusRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', maxWidth: 560, gap: 8 },
    statusText: { color: t.textMuted, fontSize: 12, flexShrink: 1 },
    boardArea: { overflow: 'hidden', borderRadius: 6 },
    messageRow: { minHeight: 20, justifyContent: 'center', paddingHorizontal: 8 },
    hint: { color: t.textMuted, fontSize: 13, textAlign: 'center' },
    invalid: { color: t.danger, fontSize: 14, fontWeight: '700', textAlign: 'center' },
    error: { color: t.danger, fontSize: 13, fontWeight: '600', textAlign: 'center' },
    previewOk: { color: t.accent, fontSize: 14, fontWeight: '700', textAlign: 'center' },
    finished: { color: t.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
    actions: { flexDirection: 'row', gap: 8, width: '100%', maxWidth: 560 },
    button: {
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 10,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
    },
    primary: { backgroundColor: t.accent, borderColor: t.accent },
    grow: { flex: 1 },
    disabled: { opacity: 0.4 },
    buttonText: { color: t.text, fontWeight: '600', fontSize: 15 },
    primaryText: { color: t.accentText, fontWeight: '700', fontSize: 15 },
    footer: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 4, paddingBottom: 4 },
    footerSide: { flex: 1 },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    themeButton: {
      paddingVertical: 10,
      paddingHorizontal: 20,
      borderRadius: 999,
      backgroundColor: t.surface,
      borderWidth: 1,
      borderColor: t.border,
    },
    themeButtonText: { color: t.text, fontWeight: '700', fontSize: 15 },
    footerLink: { color: t.textMuted, fontSize: 13, paddingVertical: 6 },
    ghost: {
      position: 'absolute',
      left: 0,
      top: 0,
      width: GHOST,
      height: GHOST,
      shadowColor: '#000',
      shadowOpacity: 0.35,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 4 },
      elevation: 8,
    },
    handoff: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, backgroundColor: t.background },
    handoffTitle: { fontSize: 28, fontWeight: '800', color: t.text },
    handoffSub: { fontSize: 15, color: t.textMuted, textAlign: 'center', lineHeight: 22 },
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16 },
    modal: { backgroundColor: t.surface, borderRadius: 16, padding: 16, gap: 12, alignItems: 'center', maxWidth: 360 },
    modalTitle: { fontSize: 16, fontWeight: '700', color: t.text },
    themeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
    letterGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
    letterChoice: {
      width: 40,
      height: 40,
      borderRadius: 6,
      backgroundColor: t.tile,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterChoiceText: { fontSize: 18, fontWeight: '800', color: t.tileText },
    unseenCount: { position: 'absolute', right: 3, bottom: 1, fontSize: 10, fontWeight: '700', color: t.tileText },
    bagLink: { textDecorationLine: 'underline' },
  })
}
