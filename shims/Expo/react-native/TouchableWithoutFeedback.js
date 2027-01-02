import { Children, cloneElement, forwardRef, memo, useRef } from 'react'
import useMergeRefs from 'react-native-web/dist/modules/useMergeRefs'
import { isDisabled, said, usePress } from './press'

const passed = ['accessibilityLabel', 'accessibilityLiveRegion', 'accessibilityRole', 'accessibilityValue', 'accessibilityHint', 'aria-label', 'role', 'id', 'nativeID', 'onBlur', 'onFocus', 'onLayout', 'testID', 'hitSlop']
const TouchableWithoutFeedback = memo(forwardRef(function TouchableWithoutFeedback(props, ref) {
  const { delayLongPress, delayPressIn, delayPressOut, hitSlop, pressRetentionOffset, rejectResponderTermination, onPress, onPressIn, onPressOut, onLongPress } = props
  const host = useRef(null), disabled = isDisabled(props), child = Children.only(props.children)
  const events = usePress(host, { disabled, delayLongPress, delayPressIn, delayPressOut, hitSlop, pressRetentionOffset, rejectResponderTermination, onPress, onPressIn, onPressOut, onLongPress })
  const merged = useMergeRefs(ref, host, child.props.ref ?? (Object.getOwnPropertyDescriptor(child, 'ref')?.get ? null : child.ref))
  return cloneElement(child, { ...Object.fromEntries(passed.filter(name => props[name] !== undefined).map(name => [name, props[name]])), ...events, ...said(props, disabled), ref: merged })
}))
TouchableWithoutFeedback.displayName = 'TouchableWithoutFeedback'
export default TouchableWithoutFeedback
