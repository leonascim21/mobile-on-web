import { forwardRef, memo, useRef, useState } from 'react'
import useMergeRefs from 'react-native-web/dist/modules/useMergeRefs'
import { View } from './index'
import { isDisabled, said, Slop, styles, usePress } from './press'

const TouchableOpacity = memo(forwardRef(function TouchableOpacity(props, ref) {
  const { activeOpacity = 0.2, children, style, delayLongPress, delayPressIn, delayPressOut, disabled: _, focusable, hitSlop, pressRetentionOffset, rejectResponderTermination, onPress, onPressIn, onPressOut, onLongPress, accessibilityState, ...rest } = props
  const host = useRef(null), disabled = isDisabled(props), [look, setLook] = useState({ duration: 0 })
  const events = usePress(host, {
    disabled, delayLongPress, delayPressIn, delayPressOut, hitSlop, pressRetentionOffset, rejectResponderTermination, onPress, onPressIn, onPressOut, onLongPress,
    // At once when the finger comes down, slower when it only comes back.
    onActive: (active, { dispatchConfig }) => setLook(active ? { opacity: activeOpacity, duration: dispatchConfig?.registrationName === 'onResponderMove' ? 150 : 0 } : { duration: 250 }),
  })
  const merged = useMergeRefs(ref, host)
  return <View {...rest} {...events} {...said(props, disabled)} ref={merged} tabIndex={disabled || focusable === false || onPress === undefined ? -1 : 0}
    style={[styles.root, !disabled && styles.active, style, look.opacity !== undefined && { opacity: look.opacity }, { transitionProperty: 'opacity', transitionDuration: `${look.duration}ms`, transitionTimingFunction: 'cubic-bezier(.455, .03, .515, .955)' }]}>
    <Slop by={hitSlop} />
    {children}
  </View>
}))
TouchableOpacity.displayName = 'TouchableOpacity'
export default TouchableOpacity
