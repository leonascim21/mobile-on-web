// Draws the layouts that native.js keeps: stacks, tabs, side menus, modals and overlays, with the same screens as react-native-screens.
import { useContext, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { css, cssColor, layer, useLook } from '../../kit/style'
import { scheme, turn } from '../../phone'
import { Image, View } from '../../react-native'
import StatusBar from '../../react-native/StatusBar'
import { Screen, ScreenStack } from '../react-native-screens'
import { Bar, isOver, useScrolledAway } from './bar'
import { SideMenu } from './menu'
import { groundOf, NativeContext, paint, Surface } from './surface'
import { BottomTabs, isOverTabs } from './tabs'

css('@keyframes rnn-fade{from{opacity:0}}')
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }
const screenProps = ({ way: { animation, duration } = {} }) => ({ stackAnimation: animation ?? 'default', transitionDuration: duration })

function Picture({ source }) { return source ? <Image source={typeof source === 'string' ? { uri: source } : source} resizeMode="cover" style={[fill, { width: '100%', height: '100%' }]} /> : null }

function ComponentView({ node, isClear }) {
  const native = useContext(NativeContext), { layout = {}, backgroundImage, bottomTabs } = native.resolved(node), isInTabs = !!node.up('BottomTabs') && node.top !== node, color = cssColor(paint(layout.componentBackgroundColor))
  return (
    <View pointerEvents="box-none" style={[fill, { backgroundColor: color ?? (isClear ? undefined : groundOf(node)) }]}>
      <Picture source={backgroundImage} />
      <View pointerEvents="box-none" style={[fill, isInTabs && !isOverTabs(bottomTabs) && { bottom: 'var(--safe-bottom, 0px)' }]}><Surface name={node.name} componentId={node.id} /></View>
    </View>
  )
}

function StackScreen({ native, stack, node }) {
  const { topBar = {}, popGesture, layout = {} } = native.resolved(node), [isScrolledAway, scrolled] = useScrolledAway(!!topBar.hideOnScroll && topBar.visible !== false)
  return (
    <Screen {...screenProps(node)} gestureEnabled={popGesture !== false} onWillAppear={() => { if (stack.shown !== node) native.coming(node) }} onAppear={() => native.appeared(stack, node)} onDisappear={() => { if (stack.shown !== node) native.cameBack(node) }}
      onDismissed={({ nativeEvent: { dismissCount } }) => native.swiped(stack, node, dismissCount)} style={{ backgroundColor: cssColor(paint(layout.backgroundColor)) }}>
      <div style={{ display: 'contents' }} onScrollCapture={scrolled}><Layout node={node} /></div>
      <Bar {...{ native, stack, node, isScrolledAway }} />
    </Screen>
  )
}

function StackView({ node }) {
  const native = useContext(NativeContext), { layout = {}, rootBackgroundImage } = native.resolved(node)
  useLayoutEffect(() => { node.isDrawn = true; return () => { node.isDrawn = false } }, [node])
  return (
    <>
      <Picture source={rootBackgroundImage} />
      <ScreenStack style={{ flex: 1, backgroundColor: cssColor(paint(layout.backgroundColor)) }}>{node.children.map(child => <StackScreen key={child.key} native={native} stack={node} node={child} />)}</ScreenStack>
    </>
  )
}

/** One that the app wrote in its own native code, which isn't in a demo. */
function External({ node }) {
  useLayoutEffect(() => { console.warn(`The screen “${node.name}” is native code of the app, which isn’t in a demo.`) }, [])
  return <View style={[fill, { backgroundColor: groundOf(node) }]} />
}

const draw = node => <Layout key={node.key} node={node} />
function Layout({ node, isClear }) {
  const native = useContext(NativeContext)
  if (!node) return null
  if (node.type === 'Component') return <ComponentView node={node} isClear={isClear} />
  if (node.type === 'Stack') return <StackView node={node} />
  if (node.type === 'BottomTabs') return <BottomTabs {...{ native, node, draw }} />
  if (node.type === 'SideMenuRoot') return <SideMenu {...{ native, node, draw }} />
  if (node.type === 'ExternalComponent') return <External node={node} />
  // A phone only has room for the first part of a split view.
  return <Layout node={node.front} />
}

function Modal({ native, node }) {
  const { modal = {}, layout = {} } = native.resolved(node), look = useLook()
  return (
    <Screen {...screenProps(node)} stackPresentation={node.kind} preventNativeDismiss={modal.swipeToDismiss === false} onWillAppear={() => native.coming(node)} onAppear={() => native.modalAppeared(node)} onDisappear={() => native.modalDisappeared(node)}
      onDismissed={() => native.swipedAway(node)} onNativeDismissCancelled={() => native.emit('RNN.ModalAttemptedToDismiss', { componentId: node.id })} style={{ backgroundColor: cssColor(paint(layout.backgroundColor)) }}><div className={look} style={{ ...fill, display: 'flex', flexDirection: 'column', background: 'none' }}><Layout node={node} /></div></Screen>
  )
}

function Window({ native, root, modals, isNew }) {
  return (
    <div style={{ ...fill, display: 'flex', flexDirection: 'column', animation: isNew ? `rnn-fade ${isNew}ms both` : undefined }}>
      <ScreenStack style={{ flex: 1 }}>
        <Screen key="root" stackAnimation="none"><Layout node={root} /></Screen>
        {modals.map(node => <Modal key={node.key} native={native} node={node} />)}
      </ScreenStack>
    </div>
  )
}

/** Over everything, and only in the way where the app wants it to be. */
function Overlay({ native, node }) {
  const look = useLook(), { overlay = {} } = native.resolved(node)
  return createPortal(<div className={look} style={{ position: 'absolute', inset: 0, zIndex: 9999, display: 'flex', flexDirection: 'column', background: 'none', pointerEvents: overlay.interceptTouchOutside === false ? 'none' : 'auto' }}><Layout node={node} isClear /></div>, layer())
}

/** The clock, and how the phone is held: as the screen in front has it. A sheet leaves the clock to what is below it. */
function useTraits(native) {
  const entry = useRef(null), turned = useRef(false)
  useLayoutEffect(() => {
    const windows = native.windows(), solid = windows.findLast(({ kind }) => kind !== 'pageSheet'), { statusBar = {}, topBar = {} } = solid ? native.resolved(solid) : {}
    const bar = { barStyle: { light: 'light-content', dark: 'dark-content' }[statusBar.style], hidden: statusBar.visible === false || (statusBar.hideWithTopBar && topBar.visible === false) || undefined }, key = JSON.stringify(bar)
    if (entry.current?.key !== key) {
      if (!entry.current) entry.current = { at: StatusBar.pushStackEntry(bar) }
      else StatusBar.replaceStackEntry(entry.current.at, bar)
      entry.current.key = key
    }
    const wanted = [windows.length ? native.resolved(windows.at(-1)).layout?.orientation ?? [] : []].flat(), isUpright = wanted.includes('portrait'), isSideways = wanted.some(one => /^(?:landscape|sensorLandscape)$/.test(one))
    if (isUpright !== isSideways) { turned.current = true; turn(isUpright ? 'portrait' : 'landscape') } else if (turned.current) { turned.current = false; turn() }
  })
}

export function Root({ native }) {
  const [, again] = useReducer(count => count + 1, 0), { root, modals, overlays, fading } = native, [, setFaded] = useState(), look = useLook()
  native.draw = () => flushSync(again)
  useTraits(native)
  useLayoutEffect(() => {
    if (!fading) return
    const timer = setTimeout(() => { if (native.fading === fading) native.fading = undefined; setFaded(fading) }, fading.duration)
    return () => clearTimeout(timer)
  }, [fading])
  return (
    <NativeContext.Provider value={native}>
      <div className={look} style={{ ...fill, background: 'none' }}>
        {[fading?.node, root].map(node => (node ? <Window key={node.key} native={native} root={node} modals={node === root ? modals : []} isNew={node === root ? fading?.duration : undefined} /> : null))}
        {overlays.map(node => <Overlay key={node.key} native={native} node={node} />)}
      </div>
    </NativeContext.Provider>
  )
}
