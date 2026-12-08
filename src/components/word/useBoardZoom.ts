import { useEffect, useRef, useState } from 'react'
import { Platform, type GestureResponderEvent, type ScrollView, type View } from 'react-native'
import { BOARD_SIZE } from '../../games/word/rules'

export const MAX_SCALE = 2.6
const ZOOM_IN_SCALE = 2.2

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

interface Touch {
  pageX: number
  pageY: number
}

/**
 * Zoom state for the Tile Words board: pinch, double-tap, and the magnifier button.
 * The board sits in a fixed-size viewport (two nested ScrollViews) and is re-rendered at a
 * larger cell size when zoomed, keeping the point under your fingers in place.
 */
export function useBoardZoom(baseCell: number, size: number = BOARD_SIZE) {
  const center = Math.floor((size * size) / 2)
  const [scale, setScale] = useState(1)
  const cellSize = Math.max(baseCell, Math.round(baseCell * scale))
  const viewportSize = baseCell * size + 4

  const viewportRef = useRef<View>(null)
  const vScrollRef = useRef<ScrollView>(null)
  const hScrollRef = useRef<ScrollView>(null)
  const scroll = useRef({ x: 0, y: 0 })
  const target = useRef<{ x: number; y: number } | null>(null)
  const cellRef = useRef(cellSize)
  cellRef.current = cellSize
  const pinch = useRef<{ dist: number; scale: number; rect: { x: number; y: number } | null } | null>(null)
  const frame = useRef<number | null>(null)

  // After the board re-renders at its new size, scroll so the focal point stays put.
  useEffect(() => {
    const t = target.current
    if (!t) return
    target.current = null
    const max = Math.max(0, cellSize * size + 4 - viewportSize)
    const x = clamp(t.x, 0, max)
    const y = clamp(t.y, 0, max)
    hScrollRef.current?.scrollTo({ x, animated: false })
    vScrollRef.current?.scrollTo({ y, animated: false })
    scroll.current = { x, y }
  }, [cellSize, viewportSize])

  /** Zoom to `next`, keeping viewport-local point (fx, fy) fixed. */
  function zoomAround(next: number, fx: number, fy: number) {
    const s = clamp(next, 1, MAX_SCALE)
    const oldCell = cellRef.current
    const newCell = Math.max(baseCell, Math.round(baseCell * s))
    const px = (scroll.current.x + fx) / oldCell
    const py = (scroll.current.y + fy) / oldCell
    target.current = { x: px * newCell - fx, y: py * newCell - fy }
    setScale(s)
  }

  /** Double-tap / magnifier: zoom in centred on a square, or back out to the whole board. */
  function toggleAt(index: number | null) {
    if (scale > 1.05) {
      target.current = { x: 0, y: 0 }
      setScale(1)
      return
    }
    const i = index ?? center
    const newCell = Math.round(baseCell * ZOOM_IN_SCALE)
    const cx = ((i % size) + 0.5) * newCell
    const cy = (Math.floor(i / size) + 0.5) * newCell
    target.current = { x: cx - viewportSize / 2, y: cy - viewportSize / 2 }
    setScale(ZOOM_IN_SCALE)
  }

  // ----- pinch -----
  const distance = (a: Touch, b: Touch) => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)

  function startPinch(touches: Touch[]) {
    const state = { dist: distance(touches[0], touches[1]), scale, rect: null as { x: number; y: number } | null }
    pinch.current = state
    viewportRef.current?.measureInWindow((x, y) => {
      state.rect = { x, y }
    })
  }

  function onTouchStart(e: GestureResponderEvent) {
    const touches = e.nativeEvent.touches as unknown as Touch[]
    if (touches.length === 2) startPinch(touches)
  }

  function onTouchMove(e: GestureResponderEvent) {
    const touches = e.nativeEvent.touches as unknown as Touch[]
    if (touches.length !== 2) return
    if (!pinch.current) return startPinch(touches)
    const p = pinch.current
    if (!p.rect || p.dist < 10) return
    const next = (p.scale * distance(touches[0], touches[1])) / p.dist
    const fx = (touches[0].pageX + touches[1].pageX) / 2 - p.rect.x
    const fy = (touches[0].pageY + touches[1].pageY) / 2 - p.rect.y
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      zoomAround(next, fx, fy)
    })
  }

  function onTouchEnd(e: GestureResponderEvent) {
    if ((e.nativeEvent.touches as unknown as Touch[]).length < 2) pinch.current = null
  }

  // On the web, stop the browser from zooming the whole page when pinching the board.
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const node = viewportRef.current as unknown as HTMLElement | null
    if (!node || typeof node.addEventListener !== 'function') return
    const block = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault()
    }
    const blockGesture = (e: Event) => e.preventDefault()
    node.addEventListener('touchmove', block, { passive: false })
    node.addEventListener('gesturestart', blockGesture)
    return () => {
      node.removeEventListener('touchmove', block)
      node.removeEventListener('gesturestart', blockGesture)
    }
  }, [])

  return {
    scale,
    zoomed: scale > 1.05,
    cellSize,
    viewportSize,
    viewportRef,
    vScrollRef,
    hScrollRef,
    toggleAt,
    touchHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
    onScrollX: (x: number) => {
      scroll.current.x = x
    },
    onScrollY: (y: number) => {
      scroll.current.y = y
    },
  }
}
