// The screens of iOS: react-native-screens hands everything over to UIKit, and this does what that does then. Navigators and apps
// run their own code for iOS on top of it.
import { Children, createContext, forwardRef, useContext, useImperativeHandle, useInsertionEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { layer } from '../kit/style'
import { Animated, StyleSheet, useColorScheme, View } from '../react-native'
import { ScreenStackHeaderConfig } from './screens/bar'
import { InScreen, InTabs, SlotContext, TransitionProgressContext } from './screens/contexts'
import { inFront, isModal, Screen as Shown } from './screens/screen'
import { Stack } from './screens/stack'
import './screens/style'

export { ScreenStackHeaderConfig }
export { ScreenStackHeaderBackButtonImage, ScreenStackHeaderCenterView, ScreenStackHeaderLeftView, ScreenStackHeaderRightView, ScreenStackHeaderSearchBarView, ScreenStackHeaderSubview, SearchBar } from './screens/bar'
export * from './screens/tabs'

let isOn = true, isFrozen = false
export const enableScreens = (on = true) => { isOn = on }
export const enableFreeze = (on = true) => { isFrozen = on }
export const screensEnabled = () => isOn
export const freezeEnabled = () => isFrozen
export const shouldUseActivityState = true
export const isSearchBarAvailableForCurrentPlatform = true
export const isHeaderBarButtonsAvailableForCurrentPlatform = true
export const isNewBackTitleImplementation = true
export const executeNativeBackPress = () => true
export const compatibilityFlags = { isNewBackTitleImplementation: true, usesHeaderFlexboxImplementation: true, usesNewAndroidHeaderHeightImplementation: true, usesStableTabsApi: true }
export const featureFlags = { experiment: {}, stable: { debugLogging: false } }

export const useTransitionProgress = () => {
  const progress = useContext(TransitionProgressContext)
  if (progress === undefined) throw new Error("Couldn't find values for transition progress. Are you inside a screen in Native Stack?")
  return progress
}

/** Puts an element that is made by hand in its place. */
function Placed({ element }) {
  const place = useRef(null)
  useLayoutEffect(() => { place.current.append(element) }, [element])
  return <div ref={place} style={{ display: 'contents' }} />
}
const box = name => Object.assign(document.createElement('div'), { className: name })

/** One that is a screen of a stack. */
const StackScreen = forwardRef(function StackScreen({ children, style, hasOwnBar, ...props }, ref) {
  const slot = useContext(SlotContext), [screen] = useState(() => Object.assign(new Shown(), { barHost: box('rns-bar'), footHost: box('rns-foot-host'), window: box('') })), isDark = useColorScheme() === 'dark'
  const modal = isModal(props), isContained = /^contained/.test(props.stackPresentation), isForm = props.stackPresentation === 'formSheet', { stack } = slot, view = useRef(null), outer = useContext(InScreen)
  Object.assign(screen, { stack, outer, isPresented: modal })
  const values = useMemo(() => ({ progress: new Animated.Value(0), closing: new Animated.Value(0), goingForward: new Animated.Value(0) }), [])
  useImperativeHandle(ref, () => view.current)
  // Before anything in it asks where it is.
  useInsertionEffect(() => {
    if (!modal || isContained) return
    layer().append(screen.window)
    return () => screen.window.remove()
  }, [modal, isContained])
  useLayoutEffect(() => { screen.window.className = `rns-window${isDark ? ' rns-dark' : ''}` }, [isDark])
  useLayoutEffect(() => { screen.props = props })
  useImperativeHandle(props.sheetRef, () => ({ selectDetent: index => screen.sheet?.select(index) }))
  useLayoutEffect(() => {
    screen.element = view.current
    screen.progress = event => {
      for (const [name, value] of Object.entries(event)) values[name].setValue(value)
      screen.say('onTransitionProgress', event)
    }
    props.onComponentRef?.(view.current)
    stack.screens.set(slot.key, screen)
    return () => {
      screen.sheet?.clean()
      inFront(screen, false)
      if (stack.screens.get(slot.key) === screen) stack.screens.delete(slot.key)
    }
  }, [])
  const background = StyleSheet.flatten(style)?.backgroundColor
  const inside = (
    <div ref={view} className="rns-screen" id={props.nativeID} data-testid={props.testID} aria-hidden={props['aria-hidden']} style={background ? { '--under': background } : undefined}>
      {isForm && props.sheetGrabberVisible ? <div className="rns-grabber" /> : null}
      <div ref={node => { screen.content = node }} className="rns-content" style={props.sheetAllowedDetents === 'fitToContents' && isForm && !hasOwnBar ? { bottom: 'auto' } : undefined}>
        <SlotContext.Provider value={null}>
          <InScreen.Provider value={screen}>
            <TransitionProgressContext.Provider value={values}>{children}</TransitionProgressContext.Provider>
          </InScreen.Provider>
        </SlotContext.Provider>
      </div>
      <Placed element={screen.footHost} />
    </div>
  )
  if (!modal) return <>{inside}<Placed element={screen.barHost} /></>
  const window = <><div ref={node => { screen.dim = node }} className="rns-dim" style={{ background: 'rgba(0,0,0,.2)' }} />{inside}</>
  return <>{isContained ? <Placed element={screen.window} /> : null}{createPortal(window, screen.window)}</>
})

/** One in a container: the navigator moves it, and only says whether it is there. */
const PlainScreen = Animated.createAnimatedComponent(forwardRef(function PlainScreen({ active, activityState = active, style, enabled: _, freezeOnBlur, shouldFreeze, onComponentRef, ...props }, ref) {
  return <View {...props} ref={ref} style={[style, activityState === 0 && { display: 'none' }]} />
}))

export const InnerScreen = forwardRef(function InnerScreen(props, ref) {
  const slot = useContext(SlotContext)
  return slot ? <StackScreen {...props} ref={ref} /> : <PlainScreen {...props} ref={ref} />
})
export const ScreenContext = createContext(InnerScreen)
export const Screen = forwardRef(function Screen(props, ref) {
  const Given = useContext(ScreenContext)
  return <Given {...props} ref={ref} />
})
export const NativeScreen = InnerScreen

export const ScreenContainer = ({ enabled: _, hasTwoStates, ...props }) => <View {...props} />
export const NativeScreenContainer = ScreenContainer
export const NativeScreenNavigationContainer = ScreenContainer

export function ScreenStack({ children, style, nativeContainerStyle, onFinishTransitioning, screensRefs, currentScreenId, goBackGesture, transitionAnimation, screenEdgeGesture, ...props }) {
  const [stack] = useState(() => new Stack()), view = useRef(null), slots = useRef([]), gone = useRef(new Set()), [, again] = useReducer(count => count + 1, 0)
  const wanted = Children.toArray(children).map(element => ({ key: element.key, element }))
  // A screen that the app took out of its list stays as it was until it has left.
  const now = [...wanted]
  for (const [index, slot] of slots.current.entries()) {
    if (gone.current.has(slot.key) || wanted.some(({ key }) => key === slot.key)) continue
    const before = slots.current.slice(0, index).findLast(one => now.some(({ key }) => key === one.key))
    now.splice(before ? now.findIndex(({ key }) => key === before.key) + 1 : 0, 0, { ...slot, isLeaving: true })
  }
  useLayoutEffect(() => stack.attach(view.current), [])
  useLayoutEffect(() => {
    slots.current = now
    for (const key of gone.current) if (wanted.some(one => one.key === key)) gone.current.delete(key)
    stack.onFinish = onFinishTransitioning
    const isThere = ({ key }) => stack.screens.get(key)?.props.activityState !== 0
    stack.sync(wanted.filter(isThere).map(({ key }) => key), now.filter(one => one.isLeaving).map(({ key }) => key), key => { gone.current.add(key); again() })
  })
  return (
    <View {...props} ref={view} style={[style, nativeContainerStyle?.backgroundColor && { backgroundColor: nativeContainerStyle.backgroundColor }]}>
      {now.map(({ key, element }) => <Slot key={key} name={key} stack={stack}>{element}</Slot>)}
    </View>
  )
}
function Slot({ name, stack, children }) {
  const slot = useMemo(() => ({ key: name, stack }), [name, stack])
  return <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
}

export const ScreenContentWrapper = View
export const ScreenFooter = ({ children, style, ...props }) => <View {...props} style={[styles.footer, style]}>{children}</View>

export const ScreenStackItem = forwardRef(function ScreenStackItem({ children, headerConfig, contentStyle, screenId, style, onHeaderHeightChange, unstable_sheetFooter: footer, unstable_safeAreaEdges, ...rest }, ref) {
  const { stackPresentation: kind = 'push', activityState, sheetAllowedDetents } = rest, hasOwnBar = kind !== 'push' && !headerConfig?.hidden, isFree = kind === 'formSheet' && sheetAllowedDetents === 'fitToContents'
  const flat = StyleSheet.flatten(contentStyle) ?? {}, { backgroundColor, ...others } = flat
  const content = <><View style={[isFree ? null : styles.fill, kind === 'formSheet' ? others : contentStyle]}>{children}</View><ScreenStackHeaderConfig {...headerConfig} />{kind === 'formSheet' && footer ? <ScreenFooter>{footer()}</ScreenFooter> : null}</>
  return (
    <Screen {...rest} ref={ref} isNativeStack screenId={screenId} stackPresentation={kind} hasOwnBar={hasOwnBar} style={[style, kind === 'formSheet' && backgroundColor !== 'transparent' && { backgroundColor }]} onHeaderHeightChange={hasOwnBar ? undefined : onHeaderHeightChange}>
      {hasOwnBar ? <ScreenStack style={styles.fill}><Screen isNativeStack activityState={activityState} onHeaderHeightChange={onHeaderHeightChange}>{content}</Screen></ScreenStack> : content}
    </Screen>
  )
})

/** Over everything of the app, and not in the way of it. */
export function FullWindowOverlay({ children }) {
  return createPortal(<div style={{ position: 'absolute', inset: 0, zIndex: 4000, pointerEvents: 'none', display: 'flex', flexDirection: 'column' }}><View style={styles.fill} pointerEvents="box-none">{children}</View></div>, layer())
}
export const GHContext = createContext(({ children }) => children)
export const NativeScreensModule = {}
export const NativeSearchBar = View
export const NativeSearchBarCommands = {}

const styles = StyleSheet.create({ fill: { flex: 1 }, footer: { position: 'absolute', left: 0, right: 0, bottom: 0 } })
