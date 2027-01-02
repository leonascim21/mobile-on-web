// The gestures of react-native-gesture-handler, if the app has it. Its own version for browsers follows the pointer by itself.
let all
const handlers = () => {
  if (all === undefined) {
    all = null
    try { all = require('react-native-gesture-handler/lib/module/web/tools/GestureHandlerOrchestrator').default } catch { /* The app does without. */ }
  }
  return all?.instance?.gestureHandlers ?? []
}
const began = 2, active = 4
/** Version 2.16 has a function for it. */
const stateOf = handler => handler.state ?? handler.getState?.()
const viewOf = handler => handler.delegate?.view
/** The one of a button or of a view that scrolls by itself, which follows what the view does. */
const isNative = handler => 'disallowInterruption' in handler
const isHeld = ({ tracker }) => (tracker?.trackedPointersCount ?? tracker?.getTrackedPointersCount?.() ?? 1) > 0
const together = (one, other) => !!(one.shouldRecognizeSimultaneously?.(other) || other.shouldRecognizeSimultaneously?.(one))

const isFollowing = one => stateOf(one) === active && !isNative(one) && isHeld(one)
/** Whether a gesture has the pointer. On a phone nothing can be pressed any more then. */
export const hasGestureActive = () => handlers().some(isFollowing)
/** Whether one has it that doesn't let this view scroll along. What is around the view only counts if `all` does. */
export const isGestureActive = (node, all) => {
  const list = handlers(), own = list.find(one => viewOf(one) === node)
  return list.some(one => isFollowing(one) && one !== own && !(own && together(one, own)) && (all || !viewOf(one)?.contains(node)))
}
/** Whether one in this view waits for how far the pointer goes, and would keep the view from scrolling. */
export const isGestureWaiting = node => handlers().some(one => stateOf(one) === began && !isNative(one) && isHeld(one) && viewOf(one) !== node && node.contains(viewOf(one)) && hasGesture(viewOf(one)))
/** Ends the gestures that wait for what the pointer does, because this view scrolls now. */
export const cancelGestures = node => {
  const list = [...handlers()], own = list.find(one => viewOf(one) === node)
  for (const one of list) if (one !== own && [began, active].includes(stateOf(one)) && !(own && together(one, own))) one.cancel()
}
/** Whether a gesture listens on this element, and so keeps a browser from scrolling there by itself. */
export const hasGesture = node => node.style?.touchAction === 'none' && node.style.userSelect === 'none'
