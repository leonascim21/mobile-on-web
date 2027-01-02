import { Children, cloneElement, forwardRef, memo, useRef } from 'react'
import useMergeRefs from 'react-native-web/dist/modules/useMergeRefs'
import { View } from './index'
import { isDisabled, said, Slop, styles, usePress, usePressed } from './press'

const TouchableHighlight = memo(forwardRef(function TouchableHighlight(props, ref) {
  const {
    activeOpacity = 0.85, underlayColor = 'black', children, style, testOnly_pressed, delayLongPress, delayPressIn, delayPressOut, disabled: _, focusable, hitSlop, pressRetentionOffset, rejectResponderTermination,
    onPress, onPressIn, onPressOut, onLongPress, onShowUnderlay, onHideUnderlay, accessibilityState, ...rest
  } = props
  const host = useRef(null), disabled = isDisabled(props), [pressed, setPressed] = usePressed(testOnly_pressed === true), isUsed = onPress || onPressIn || onPressOut || onLongPress
  const events = usePress(host, {
    disabled, delayLongPress, delayPressIn, delayPressOut, hitSlop, pressRetentionOffset, rejectResponderTermination, onPress, onPressIn, onPressOut, onLongPress,
    onActive(active) {
      if (!isUsed) return
      setPressed(active)
      if (active) onShowUnderlay?.()
      else onHideUnderlay?.()
    },
  })
  const merged = useMergeRefs(ref, host), child = Children.only(children)
  return <View {...rest} {...events} {...said(props, disabled)} ref={merged} tabIndex={disabled || focusable === false || onPress === undefined ? -1 : 0}
    style={[styles.root, !disabled && styles.active, style, pressed && { backgroundColor: underlayColor }]}>
    <Slop by={hitSlop} />
    {cloneElement(child, { style: [child.props.style, pressed && { opacity: activeOpacity }] })}
  </View>
}))
TouchableHighlight.displayName = 'TouchableHighlight'
export default TouchableHighlight
