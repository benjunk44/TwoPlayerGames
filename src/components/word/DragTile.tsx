import { useRef, type ReactNode } from 'react'
import { PanResponder, View, type StyleProp, type ViewStyle } from 'react-native'

export interface DragHandlers {
  /** Called once the finger has moved far enough to count as a drag (page coordinates). */
  onDragStart: (x: number, y: number) => void
  onDragMove: (x: number, y: number) => void
  onDragEnd: (x: number, y: number) => void
  onDragCancel: () => void
  /** A touch that didn't move: treated as a tap. */
  onTap: () => void
}

const DRAG_THRESHOLD = 6

/** Wraps a tile so it can be tapped or dragged. Latest handlers are read from a ref. */
export default function DragTile({
  handlers,
  disabled,
  style,
  children,
}: {
  handlers: DragHandlers
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const latest = useRef({ handlers, disabled })
  latest.current = { handlers, disabled }
  const dragging = useRef(false)

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.current.disabled,
      onMoveShouldSetPanResponder: () => !latest.current.disabled,
      // Don't let a surrounding ScrollView (zoomed board) steal an active drag.
      onPanResponderTerminationRequest: () => !dragging.current,
      onPanResponderGrant: () => {
        dragging.current = false
      },
      onPanResponderMove: (evt, g) => {
        const { pageX, pageY } = evt.nativeEvent
        if (!dragging.current) {
          if (Math.hypot(g.dx, g.dy) < DRAG_THRESHOLD) return
          dragging.current = true
          latest.current.handlers.onDragStart(pageX, pageY)
        }
        latest.current.handlers.onDragMove(pageX, pageY)
      },
      onPanResponderRelease: (evt) => {
        if (dragging.current) latest.current.handlers.onDragEnd(evt.nativeEvent.pageX, evt.nativeEvent.pageY)
        else latest.current.handlers.onTap()
        dragging.current = false
      },
      onPanResponderTerminate: () => {
        if (dragging.current) latest.current.handlers.onDragCancel()
        dragging.current = false
      },
    }),
  ).current

  return (
    <View style={style} {...responder.panHandlers}>
      {children}
    </View>
  )
}
