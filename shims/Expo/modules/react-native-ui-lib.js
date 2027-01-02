// The native half of Wix's components, which are in JavaScript for the rest.
import { useLayoutEffect, useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { provide, provideViews } from '../react-native/NativeModules'
import { insetsOf } from './screens/insets'

const colorOf = color => (typeof color === 'number' ? `rgb(${(color >> 16) & 255} ${(color >> 8) & 255} ${color & 255} / ${(color >>> 24) / 255})` : color)

/** Everything is dark but for a hole at a place, or where a view is. */
function Highlighter({ style, testID, overlayColor = 'rgba(0,0,0,0.8)', borderRadius, strokeColor, strokeWidth = 0, highlightFrame, highlightViewTag: view, highlightViewTagParams: more, minimumRectSize = {}, innerPadding = 0 }) {
  const own = useRef(null), [place, setPlace] = useState()
  useLayoutEffect(() => {
    if (!view?.getBoundingClientRect || !own.current) return
    const { left, top, width, height } = view.getBoundingClientRect(), from = own.current.getBoundingClientRect(), x = left - from.left, y = top - from.top
    // Older versions say `padding`, as one number or for each side, and newer ones give each side a name.
    const { padding } = more ?? {}, by = side => more?.[`padding${side}`] ?? (typeof padding === 'number' ? padding : padding?.[side.toLowerCase()] ?? 0)
    const wide = Math.max(width + innerPadding * 2, minimumRectSize.width ?? 0), high = Math.max(height + innerPadding * 2, minimumRectSize.height ?? 0)
    setPlace(more ? { x: x - by('Left') + (more.offsetX ?? more.offset?.x ?? 0), y: y - by('Top') + (more.offsetY ?? more.offset?.y ?? 0), width: width + by('Left') + by('Right'), height: height + by('Top') + by('Bottom') }
      : { x: x - (wide - width) / 2, y: y - (high - height) / 2, width: wide, height: high })
  }, [view])
  const hole = place ?? (highlightFrame?.width > 0 && highlightFrame.height > 0 ? highlightFrame : null), dark = colorOf(overlayColor)
  return <View ref={own} style={[style, { overflow: 'hidden' }, !hole && { backgroundColor: dark }]} testID={testID}>
    {hole && <div style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.width, height: hole.height, borderRadius: borderRadius ?? '50%', boxShadow: `0 0 0 9999px ${dark}`, outline: strokeColor && strokeWidth ? `${strokeWidth / 2}px solid ${colorOf(strokeColor)}` : undefined }} />}
  </View>
}

provideViews({ HighlighterView: Highlighter })
provide({
  SafeAreaManager: { getSafeAreaInsets: async () => insetsOf(), addListener() {}, removeListeners() {} },
  KeyboardTrackingViewTempManager: { KeyboardTrackingScrollBehaviorNone: 0, KeyboardTrackingScrollBehaviorScrollToBottomInvertedOnly: 1, KeyboardTrackingScrollBehaviorFixedOffset: 2, getNativeProps: async () => ({ trackingViewHeight: 0, keyboardHeight: 0, contentTopInset: 0 }), scrollToStart() {} },
  // The visitor’s keyboard is a real one, so there is no place on the screen for another in its stead.
  CustomInputControllerTemp: { presentCustomInputComponent() {}, resetInput() {}, expandFullScreenForInput() {}, resetSizeForInput() {}, dismissKeyboard: () => Keyboard.dismiss(), addListener() {}, removeListeners() {} },
})
