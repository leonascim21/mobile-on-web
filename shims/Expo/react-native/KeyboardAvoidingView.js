import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import Keyboard from './Keyboard'
import View from './View'

// What it keeps free is the bar above the keyboard: the keyboard itself covers nothing. As in React Native, its place counts from
// what it is in, and `padding` leaves no padding of its own at the bottom.
const KeyboardAvoidingView = forwardRef(({ behavior, enabled = true, keyboardVerticalOffset = 0, contentContainerStyle, style, children, ...others }, ref) => {
  const host = useRef(null), whole = useRef(0), [room, setRoom] = useState(0), bottom = enabled ? room : 0
  useImperativeHandle(ref, () => host.current)
  useLayoutEffect(() => {
    const look = ({ endCoordinates: { height, screenY } }) => {
      const { offsetTop, offsetHeight } = host.current
      if (behavior !== 'height' || !whole.current) whole.current = offsetHeight
      setRoom(height ? Math.max(0, offsetTop + whole.current - screenY + keyboardVerticalOffset) : 0)
    }
    const metrics = Keyboard.metrics()
    if (metrics) look({ endCoordinates: metrics })
    const all = [Keyboard.addListener('keyboardWillShow', look), Keyboard.addListener('keyboardWillHide', () => { whole.current = 0; setRoom(0) })]
    return () => { for (const one of all) one.remove() }
  }, [behavior, keyboardVerticalOffset])
  const own = behavior === 'padding' ? { paddingBottom: bottom } : behavior === 'height' && bottom ? { height: whole.current - bottom, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' } : undefined
  return <View {...others} ref={host} style={[style, own]}>{behavior === 'position' ? <View style={[contentContainerStyle, { bottom }]}>{children}</View> : children}</View>
})
KeyboardAvoidingView.displayName = 'KeyboardAvoidingView'
export default KeyboardAvoidingView
