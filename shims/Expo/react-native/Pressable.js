import { forwardRef, memo, useRef } from 'react'
import useMergeRefs from 'react-native-web/dist/modules/useMergeRefs'
import { View } from './index'
import { isDisabled, said, Slop, styles, usePress, usePressed } from './press'

const Pressable = memo(forwardRef(function Pressable(props, ref) {
  const {
    children, style, testOnly_pressed, unstable_pressDelay, delayLongPress, delayPressIn = unstable_pressDelay, delayPressOut, hitSlop, pressRetentionOffset, cancelable, focusable, tabIndex,
    onPress, onPressIn, onPressOut, onPressMove, onLongPress, onHoverIn, onHoverOut, delayHoverIn, delayHoverOut, disabled: _, accessibilityState, android_ripple, android_disableSound, ...rest
  } = props
  const host = useRef(null), disabled = isDisabled(props), [pressed, onActive] = usePressed(testOnly_pressed === true), state = { pressed }
  const events = usePress(host, { disabled, delayLongPress, delayPressIn, delayPressOut, hitSlop, pressRetentionOffset, rejectResponderTermination: cancelable === false, onPress, onPressIn, onPressOut, onPressMove, onLongPress, onActive, shortest: 130 })
  const merged = useMergeRefs(ref, host)
  return <View {...rest} {...events} {...said(props, disabled)} {...keys(rest, events)} ref={merged} tabIndex={tabIndex ?? (disabled || focusable === false ? -1 : 0)}
    style={[styles.root, !disabled && styles.active, typeof style === 'function' ? style(state) : style]}>
    <Slop by={hitSlop} />
    {typeof children === 'function' ? children(state) : children}
  </View>
}))
/** Both what the app gives and ours, where an app can have its own. */
const keys = (rest, events) => Object.fromEntries(['onKeyDown', 'onContextMenu', 'onClick'].filter(name => rest[name]).map(name => [name, event => { events[name]?.(event); rest[name](event) }]))
Pressable.displayName = 'Pressable'
export default Pressable
