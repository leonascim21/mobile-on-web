import { useInsertionEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { VirtualizedListContextResetter } from 'react-native-web/dist/vendor/react-native/VirtualizedList/VirtualizedListContext'
import { glass } from '../made-for'
import { onTurn, orientation } from '../phone'
import { View } from './index'
import { stretch } from './motion'
import { isAtTop, onPull } from './pull'
import StatusBar from './StatusBar'
import { css, h } from './system'

const top = glass ? 'calc(max(env(safe-area-inset-top), 20px) + 1px)' : 'calc(max(env(safe-area-inset-top), 20px) + 10px)'
css(`
.ios-modal { position: fixed; inset: 0; z-index: 9999; overflow: hidden; outline: none }
.ios-modal > div { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; transition: transform .5s cubic-bezier(.32, .72, 0, 1), opacity .3s }
.ios-modal.slide:not(.shown) > .card { transform: translateY(100%) }
.ios-modal.fade:not(.shown) > .card { opacity: 0 }
.ios-modal.none > div { transition: none }
.ios-modal.sheet > .card { top: ${top}; border-radius: ${glass ? '38px 38px' : '10px 10px'} 0 0 }
.ios-modal.sheet > .card > * { --safe-top: 0px }
.ios-modal.sheet.shown > .card { transform: translateY(var(--pulled, 0px)) }
.ios-modal.sheet.pulled > .card { transition: none }
.ios-modal > .dim { opacity: 0; background: ${glass ? '#0003' : '#00000026'}; transition: opacity .4s }
.ios-modal.shown > .dim { opacity: 1 }
`)

/** What is open, the last one on top. The screen below each can't be used, and in iOS 18 makes room for a sheet. */
const open = []
const below = layer => open[open.indexOf(layer) - 1]?.node.querySelector('.card') ?? document.querySelector('#root')
function makeRoom(layer, isOpen) {
  const screen = below(layer), { style } = screen, isRoot = screen.id === 'root'
  clearTimeout(screen.room)
  style.transition = 'transform .5s cubic-bezier(.32, .72, 0, 1), border-radius .5s'
  if (!isOpen) {
    style.transform = style.borderRadius = ''
    screen.room = setTimeout(() => { style.transition = style.overflow = style.transformOrigin = ''; if (isRoot) document.querySelector('#app').style.background = '' }, 500)
    return
  }
  if (isRoot) document.querySelector('#app').style.background = '#000'
  Object.assign(style, { overflow: 'hidden', borderRadius: '10px', transformOrigin: 'top', transform: isRoot ? `translateY(max(env(safe-area-inset-top), 20px)) scale(${1 - 32 / window.innerWidth})` : `translateY(-10px) scale(${1 - 32 / window.innerWidth})` })
}

function Layer(props) {
  const { visible, kind, isSheet, color, backdropStyle, children } = props
  const [layer] = useState(() => ({ node: h('div') })), [shown, setShown] = useState(false), { current: state } = useRef({})
  // While it goes away it shows what it last had.
  if (visible) state.children = children
  state.props = props
  const length = kind === 'slide' ? 500 : kind === 'fade' ? 300 : 0
  const leave = () => {
    if (state.isLeaving) return
    state.isLeaving = true
    clearTimeout(state.timer)
    setShown(false)
    below(layer).inert = false
    if (isSheet && !glass) { makeRoom(layer, false); StatusBar.popStackEntry(state.bar) }
    layer.node.firstChild.inert = true
    state.timer = setTimeout(() => { close(); state.props.onGone() }, length)
  }
  const close = () => {
    if (open.includes(layer)) open.splice(open.indexOf(layer), 1)
    layer.node.remove()
  }

  // Before the effects of what is in it, which can want the focus.
  useInsertionEffect(() => { document.body.append(layer.node) }, [])
  useLayoutEffect(() => {
    const before = document.activeElement
    if (!layer.node.isConnected) document.body.append(layer.node)
    open.push(layer)
    const screen = below(layer), container = layer.node.firstChild
    // A field in it can have the focus already.
    if (!layer.node.contains(before)) { if (before !== document.body) before?.blur(); container.focus({ preventScroll: true }) }
    screen.inert = true
    if (isSheet && !glass) { makeRoom(layer, true); state.bar = StatusBar.pushStackEntry({ barStyle: 'light-content' }) }
    // So that there is something to move from.
    container.getBoundingClientRect()
    setShown(true)
    state.props.onOrientationChange?.({ nativeEvent: { orientation: orientation() } })
    const stop = onTurn(to => state.props.onOrientationChange?.({ nativeEvent: { orientation: to } }))
    state.timer = setTimeout(() => state.props.onShow?.({ nativeEvent: { target: container } }), length)
    return () => {
      stop()
      clearTimeout(state.timer)
      if (!state.isLeaving) {
        screen.inert = false
        if (isSheet && !glass) { makeRoom(layer, false); StatusBar.popStackEntry(state.bar) }
      }
      close()
      state.isLeaving = false
    }
  }, [])
  useLayoutEffect(() => { if (!visible) leave() }, [visible])

  const ask = () => state.props.onRequestClose?.({ nativeEvent: {}, preventDefault() {}, stopPropagation() {} })
  useLayoutEffect(() => {
    const keys = event => { if (event.key === 'Escape' && open.at(-1) === layer && !state.isLeaving && !document.querySelector('.ios-layer.shown')) ask() }
    document.addEventListener('keydown', keys, true)
    const container = layer.node.firstChild, card = container.querySelector('.card')
    const stop = isSheet && onPull(card, {
      canStart: target => !state.isLeaving && isAtTop(target, card),
      onStart: () => container.classList.add('pulled'),
      // It gives way only a little if the app decides whether it closes.
      onMove: by => container.style.setProperty('--pulled', `${state.props.allowSwipeDismissal ? by : stretch(by, 200)}px`),
      onEnd(by, speed) {
        const isFar = by > card.offsetHeight / 2 || (speed > 0.5 && by > 20)
        container.classList.remove('pulled')
        container.style.removeProperty('--pulled')
        if (state.props.allowSwipeDismissal ? !isFar : by < 60 && speed < 0.5) return
        if (state.props.allowSwipeDismissal) leave()
        ask()
      },
    })
    return () => { document.removeEventListener('keydown', keys, true); if (stop) stop() }
  }, [])

  // What is pressed in it isn't pressed in what it belongs to.
  const own = event => event.stopPropagation()
  return createPortal(
    <div className={`ios-modal ${kind} ${isSheet ? 'sheet' : ''} ${shown ? 'shown' : ''}`} role="dialog" aria-modal="true" tabIndex={-1} onClick={own} onKeyDown={own}>
      {isSheet && <div className="dim" />}
      <div className="card" data-testid={props.testID}><VirtualizedListContextResetter><View onStartShouldSetResponder={() => true} style={[{ flex: 1, backgroundColor: color }, backdropStyle]}>{state.children}</View></VirtualizedListContextResetter></div>
    </div>, layer.node)
}

export default function Modal({ visible = true, animated, animationType = animated ? 'slide' : 'none', transparent, presentationStyle = transparent ? 'overFullScreen' : 'fullScreen', backdropColor, style, onDismiss, children, ...others }) {
  const [isThere, setThere] = useState(false), [round, setRound] = useState(0)
  if (visible && !isThere) setThere(true)
  const gone = useRef(onDismiss)
  gone.current = onDismiss
  if (!isThere) return null
  return <Layer {...others} key={round} visible={!!visible} kind={animationType || 'none'} isSheet={presentationStyle === 'pageSheet' || presentationStyle === 'formSheet'} color={transparent ? 'transparent' : backdropColor ?? 'white'} backdropStyle={style}
    onGone={() => { setThere(false); setRound(round + 1); gone.current?.() }}>{children}</Layer>
}
