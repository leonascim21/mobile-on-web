// The room the phone's bars take, right from the first render on. The package itself asks the browser, which tells a page in a
// frame nothing, and knows only after the first frame is drawn.
import { createContext, forwardRef, useContext, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from '../react-native'
import { insetsOf, onInsets, windowFrame } from './screens/insets'

export const SafeAreaInsetsContext = createContext(null)
export const SafeAreaFrameContext = createContext(null)
export const SafeAreaCornerAdaptedInsetsContext = createContext(null)
// What the views themselves go by, whatever an app puts in the contexts above.
const Measured = createContext(null)

export const initialWindowMetrics = { frame: windowFrame(), insets: insetsOf() }
/** @deprecated */
export const initialWindowSafeAreaInsets = initialWindowMetrics.insets

const isSame = (one, other) => one === other || (!!one && !!other && Object.keys(one).every(key => one[key] === other[key]))

export const NativeSafeAreaProvider = forwardRef(function NativeSafeAreaProvider({ children, onInsetsChange, ...others }, ref) {
  const view = useRef(null), listener = useRef(), last = useRef({})
  useLayoutEffect(() => { listener.current = onInsetsChange })
  useImperativeHandle(ref, () => view.current)
  useLayoutEffect(() => {
    const look = () => {
      const element = view.current
      // One that isn't shown has no place, and keeps what it had.
      if (!element?.isConnected || (!element.offsetWidth && !element.offsetHeight)) return
      const insets = insetsOf(element), frame = { x: element.offsetLeft, y: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight }
      if (isSame(last.current.insets, insets) && isSame(last.current.frame, frame)) return
      last.current = { insets, frame }
      listener.current?.({ nativeEvent: { insets, frame, verticalCornerAdaptedInsets: insets, horizontalCornerAdaptedInsets: insets } })
    }
    look()
    const sizes = new ResizeObserver(look), stop = onInsets(look)
    sizes.observe(view.current)
    return () => { sizes.disconnect(); stop() }
  }, [])
  return <View ref={view} {...others}>{children}</View>
})

export const SafeAreaProvider = forwardRef(function SafeAreaProvider({ children, initialMetrics, initialSafeAreaInsets, style, ...others }, ref) {
  const above = useContext(SafeAreaInsetsContext), frameAbove = useContext(SafeAreaFrameContext)
  const [insets, setInsets] = useState(() => initialMetrics?.insets ?? initialSafeAreaInsets ?? above ?? insetsOf())
  const [frame, setFrame] = useState(() => initialMetrics?.frame ?? frameAbove ?? windowFrame())
  const onInsetsChange = ({ nativeEvent }) => {
    setInsets(now => (isSame(now, nativeEvent.insets) ? now : nativeEvent.insets))
    setFrame(now => (isSame(now, nativeEvent.frame) ? now : nativeEvent.frame))
  }
  const corners = useMemo(() => ({ vertical: insets, horizontal: insets }), [insets])
  return (
    <NativeSafeAreaProvider ref={ref} style={[styles.fill, style]} {...others} onInsetsChange={onInsetsChange}>
      <Measured.Provider value={insets}>
        <SafeAreaFrameContext.Provider value={frame}>
          <SafeAreaInsetsContext.Provider value={insets}>
            <SafeAreaCornerAdaptedInsetsContext.Provider value={corners}>{children}</SafeAreaCornerAdaptedInsetsContext.Provider>
          </SafeAreaInsetsContext.Provider>
        </SafeAreaFrameContext.Provider>
      </Measured.Provider>
    </NativeSafeAreaProvider>
  )
})

export const SafeAreaListener = ({ onChange, style, children, ...others }) => (
  <NativeSafeAreaProvider {...others} style={[styles.fill, style]} onInsetsChange={({ nativeEvent: { insets, frame } }) => onChange({ insets, frame })}>{children}</NativeSafeAreaProvider>
)

const message = 'No safe area value available. Make sure you are rendering `<SafeAreaProvider>` at the top of your app.'
export function useSafeAreaInsets() {
  const insets = useContext(SafeAreaInsetsContext)
  if (insets == null) throw new Error(message)
  return insets
}
export function useSafeAreaFrame() {
  const frame = useContext(SafeAreaFrameContext)
  if (frame == null) throw new Error(message)
  return frame
}
export const useSafeArea = useSafeAreaInsets
export const SafeAreaConsumer = SafeAreaInsetsContext.Consumer
export const SafeAreaContext = SafeAreaInsetsContext
export const withSafeAreaInsets = Component => forwardRef(function WithSafeAreaInsets(props, ref) {
  return <Component {...props} insets={useSafeAreaInsets()} ref={ref} />
})

const sides = { top: ['Top', 'Vertical'], right: ['Right', 'Horizontal'], bottom: ['Bottom', 'Vertical'], left: ['Left', 'Horizontal'] }
export const SafeAreaView = forwardRef(function SafeAreaView({ edges, mode = 'padding', cornerAdaptation: _, style, ...others }, ref) {
  const insets = useContext(Measured) ?? initialWindowMetrics.insets
  const room = useMemo(() => {
    const flat = StyleSheet.flatten(style) ?? {}
    const how = edges == null ? { top: 'additive', right: 'additive', bottom: 'additive', left: 'additive' } : Array.isArray(edges) ? Object.fromEntries(edges.map(edge => [edge, 'additive'])) : edges
    return Object.fromEntries(Object.entries(sides).flatMap(([side, [name, axis]]) => {
      const ways = side === 'left' ? ['Start'] : side === 'right' ? ['End'] : []
      const own = [`${mode}${name}`, ...ways.map(way => mode + way), mode + axis, mode].map(key => flat[key]).find(value => value != null) ?? 0
      if (!how[side] || how[side] === 'off' || typeof own !== 'number') return []
      return [[`${mode}${name}`, how[side] === 'maximum' ? Math.max(insets[side], own) : insets[side] + own]]
    }))
  }, [edges, mode, style, insets])
  return <View {...others} ref={ref} style={[style, room]} />
})

const styles = StyleSheet.create({ fill: { flex: 1 } })
