import { useCallback, useEffect, useRef, useState } from 'react'
import usePressEvents from 'react-native-web/dist/modules/usePressEvents'
import { keepPage } from './inside/links'

const edges = (given, otherwise) => typeof given === 'number' ? { top: given, left: given, bottom: given, right: given } : { ...otherwise, ...given }
const isNear = (rect, { pageX: x, pageY: y }, by) => x >= rect.left - by.left && x <= rect.right + by.right && y >= rect.top - by.top && y <= rect.bottom + by.bottom

// A press with a key comes as the browser's own event.
const whole = event => event.nativeEvent ? event : { nativeEvent: event, target: event.target, currentTarget: event.target, type: event.type, timeStamp: event.timeStamp, persist() {}, preventDefault: () => event.preventDefault(), stopPropagation: () => event.stopPropagation(), isDefaultPrevented: () => event.defaultPrevented }

/**
 * What a press does, for everything that can be pressed. React Native for browsers knows presses, clicks, keys and links. This adds
 * an iPhone's ways: it feels a finger at once and for long enough to see it (`shortest`), lets go when the finger leaves and takes
 * it back when it returns, and a movement that becomes a scroll isn't a press. A phone has nothing like hovering.
 */
export function usePress(hostRef, { disabled, delayLongPress, delayPressIn, delayPressOut, hitSlop, pressRetentionOffset, rejectResponderTermination, onPress, onPressIn, onPressOut, onPressMove, onLongPress, onActive, shortest = 0 }) {
  const state = useRef({}).current
  Object.assign(state, { onPress, onPressIn, onPressOut, onActive })
  // What is pressed can be a component of a package, which isn't the element itself.
  const boxOf = event => (hostRef.current?.getBoundingClientRect ? hostRef.current : event.currentTarget)?.getBoundingClientRect?.()
  const release = event => {
    clearTimeout(state.timer)
    if (!state.active) return
    state.active = false
    state.onActive?.(false, event)
    state.onPressOut?.(event)
  }
  const activate = given => {
    const event = whole(given)
    release(event)
    Object.assign(state, { active: true, at: Date.now() })
    state.onActive?.(true, event)
    state.onPressIn?.(event)
  }
  const deactivate = given => {
    if (!state.active) return
    const event = whole(given)
    clearTimeout(state.timer)
    const wait = Math.max(shortest - (Date.now() - state.at), delayPressOut ?? 0)
    if (wait > 0) state.timer = setTimeout(release, wait, event)
    else release(event)
  }
  const events = usePressEvents(hostRef, {
    cancelable: !rejectResponderTermination, disabled, delayLongPress: Math.max(10, delayLongPress ?? 500 - (delayPressIn ?? 0)), delayPressStart: delayPressIn ?? 0, onLongPress,
    onPress: onPress && (given => {
      const event = whole(given), { nativeEvent } = event, box = boxOf(event)
      if (nativeEvent.clientX !== undefined && nativeEvent.locationX === undefined && box) {
        const { left, top } = box
        Object.assign(nativeEvent, { locationX: nativeEvent.clientX - left, locationY: nativeEvent.clientY - top, timestamp: nativeEvent.timeStamp })
      }
      state.onPress?.(event)
      // The click of a press ends here, and the page never hears of it.
      if (nativeEvent.type === 'click') keepPage(nativeEvent)
    }),
    onPressStart: activate, onPressEnd: deactivate,
    onPressMove(event) {
      onPressMove?.(event)
      const { touches, changedTouches } = event.nativeEvent, touch = touches?.[0] ?? changedTouches?.[0], box = boxOf(event)
      if (!box || touch?.pageX === undefined) return
      const slop = edges(hitSlop, edges(0)), near = edges(pressRetentionOffset, { top: 20, left: 20, bottom: 30, right: 20 })
      const isInside = isNear(box, touch, Object.fromEntries(Object.keys(near).map(edge => [edge, near[edge] + slop[edge]])))
      if (!isInside && state.active && !state.left) { state.left = true; deactivate(event) } else if (isInside && state.left) { state.left = false; activate(event) }
    },
  })
  // Only if it is gone, or its screen hidden, before it is let go.
  useEffect(() => () => {
    clearTimeout(state.timer)
    if (!state.active) return
    state.active = false
    state.onActive?.(false, {})
  }, [state])
  return useRef({
    ...events,
    onResponderGrant(event) { state.taken = state.left = false; events.onResponderGrant(event) },
    onResponderTerminate(event) { state.taken = true; events.onResponderTerminate(event) },
    onClick(event) {
      if (state.taken && event.nativeEvent.detail) {
        state.taken = false
        event.stopPropagation()
        event.preventDefault()
      } else events.onClick(event)
    },
  }).current
}

/** The same with what shows it: whether something is pressed. */
export function usePressed(forced = false) {
  const [pressed, setPressed] = useState(false)
  return [pressed || forced, useCallback(active => setPressed(active), [])]
}

/** Which of them says that it can't be pressed. */
export const isDisabled = ({ disabled, 'aria-disabled': aria, accessibilityState }) => disabled ?? aria ?? accessibilityState?.disabled ?? undefined
/** What react-native-web has under other names than React Native's newer and older ones. */
export const said = ({ accessibilityState = {}, ...props }, disabled) => ({
  ...disabled == null ? {} : { 'aria-disabled': disabled },
  ...Object.fromEntries(Object.entries(accessibilityState ?? {}).flatMap(([name, value]) => value == null || name === 'disabled' || props[`aria-${name}`] != null ? [] : [[`aria-${name}`, value]])),
})
export const styles = {
  // On a phone only a text that says so can be selected.
  root: { userSelect: 'none', WebkitTouchCallout: 'none' },
  active: { cursor: 'pointer', touchAction: 'manipulation' },
}

/** What makes it easier to hit. */
export const Slop = ({ by }) => {
  if (!by) return null
  const { top, left, bottom, right } = edges(by, edges(0))
  return <div style={{ position: 'absolute', top: -top, left: -left, bottom: -bottom, right: -right }} />
}
