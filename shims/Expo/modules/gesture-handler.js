// The gestures are the package's own. This is what iOS does and browsers don't: lists still scroll under a finger that could mean
// a gesture, they stop once it does, and a trackpad can pinch and turn.
import NodeManager from 'real:react-native-gesture-handler/lib/module/web/tools/NodeManager'
import InteractionManager from 'real:react-native-gesture-handler/lib/module/web/tools/InteractionManager'
import { GestureHandlerWebDelegate } from 'real:react-native-gesture-handler/lib/module/web/tools/GestureHandlerWebDelegate'
import { Gestures } from 'real:react-native-gesture-handler/lib/module/web/Gestures'
import * as real from 'real:react-native-gesture-handler'
import { forwardRef } from 'react'
import { FlatList, SectionList, StyleSheet, VirtualizedList } from 'react-native'
import createReactDOMStyle from 'react-native-web/dist/exports/StyleSheet/compiler/createReactDOMStyle'
import { freeFor, touchActionOf } from './touch-action'
export * from 'real:react-native-gesture-handler'

/** On a phone a handler made by Reanimated gets everything, so nobody passes it twice. */
const whole = Handler => Handler && forwardRef((props, ref) => <Handler {...props} ref={ref} {...props.onGestureEvent?.__workletHash && !props.onHandlerStateChange && { onHandlerStateChange: props.onGestureEvent }} />)
export const PanGestureHandler = whole(real.PanGestureHandler), TapGestureHandler = whole(real.TapGestureHandler), LongPressGestureHandler = whole(real.LongPressGestureHandler)
export const PinchGestureHandler = whole(real.PinchGestureHandler), RotationGestureHandler = whole(real.RotationGestureHandler), FlingGestureHandler = whole(real.FlingGestureHandler)

// Reanimated changes these directly, and stumbles over a list that can't be changed so.
for (const List of [FlatList, SectionList, VirtualizedList]) {
  List.prototype.setNativeProps ??= function ({ style } = {}) { const node = this.getScrollableNode?.(); if (style && node?.style) Object.assign(node.style, createReactDOMStyle(StyleSheet.flatten(style))) }
}
/** The older drawer changes views so. They already have what it changes, but for who can touch what is under the drawer. */
export const DrawerLayout = real.DrawerLayout && class extends real.DrawerLayout {
  componentDidMount() {
    super.componentDidMount?.()
    for (const name of ['accessibilityIsModalView', 'pointerEventsView']) {
      const node = this[name]?.current
      if (node) node.setNativeProps ??= ({ pointerEvents }) => { if (pointerEvents) node.style.pointerEvents = pointerEvents }
    }
  }
}

const kinds = Object.entries(Gestures).map(([name, type]) => [name.replace(/(?:View)?GestureHandler$/, ''), type])
const kindOf = handler => kinds.find(([, type]) => handler instanceof type)?.[0]
const tagOf = handler => handler.handlerTag ?? handler.getTag()
// All of them are only private in TypeScript, and have other names in version 2.
const all = () => Object.values(NodeManager.nodes ?? NodeManager.gestures).filter(handler => handler.delegate?.view)
const isOn = handler => handler.enabled ?? handler.isEnabled?.() ?? true
const isActive = handler => (handler.currentState ?? handler.state) === 4

const scrollsIn = view => {
  const found = new Set()
  for (let one = view.parentElement; one && found.size < 2; one = one.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(one)
    if (/auto|scroll/.test(overflowX) && one.scrollWidth > one.clientWidth) found.add('x')
    if (/auto|scroll/.test(overflowY)) found.add('y')
  }
  return found
}
const changed = new Set()
/** The package always says "none", so that nothing scrolls where anything listens. */
function look() {
  const handlers = all()
  for (const view of changed) {
    const own = handlers.filter(handler => handler.delegate.view === view && isOn(handler))
    if (view.isConnected && view.style.touchAction === 'none' && own.length && !own.some(handler => handler.touchAction ?? handler.config?.touchAction)) view.style.touchAction = touchActionOf(own.map(handler => freeFor(kindOf(handler), handler)), scrollsIn(view))
  }
  changed.clear()
}
for (const name of ['init', 'updateDOM']) {
  const real = GestureHandlerWebDelegate.prototype[name]
  if (real) GestureHandlerWebDelegate.prototype[name] = function (...args) {
    real.apply(this, args)
    if (!changed.size) setTimeout(look)
    if (this.view?.style) changed.add(this.view)
  }
}

// A list takes the finger from other gestures once it scrolls. The package goes by how far the finger went, also where nothing can scroll.
const Native = Gestures.NativeViewGestureHandler.prototype, { begin, activate } = Native, starts = new WeakMap(), placeOf = ({ scrollLeft, scrollTop }) => scrollLeft + ' ' + scrollTop
Native.begin = function (...args) {
  const { view } = this.delegate
  if (view && /auto|scroll/.test(getComputedStyle(view).overflow)) starts.set(this, placeOf(view))
  else starts.delete(this)
  return begin.apply(this, args)
}
Native.activate = function (...args) { if (starts.get(this) !== placeOf(this.delegate.view ?? {})) return activate.apply(this, args) }

const under = (target, test) => all().filter(handler => isOn(handler) && handler.delegate.view.contains(target) && test(kindOf(handler), handler))
const goesWithScrolling = handler => {
  const nodes = NodeManager.nodes ?? NodeManager.gestures, together = InteractionManager.instance?.simultaneousRelations
  return together?.get(tagOf(handler))?.some(tag => kindOf(nodes[tag]) === 'Native') || all().some(one => kindOf(one) === 'Native' && together?.get(tagOf(one))?.includes(tagOf(handler)))
}
/** A list that was switched off after the finger came down, which browsers only ask about then. */
function isSwitchedOff(target) {
  for (let one = target; one?.style; one = one.parentElement) {
    const { overflowY, touchAction } = getComputedStyle(one)
    if (touchAction === 'none') return true
    // What is around it has no say in this one.
    if (/auto|scroll/.test(overflowY) && one.scrollHeight > one.clientHeight) return false
  }
  return false
}
document.addEventListener('touchmove', event => {
  if (!event.cancelable || event.defaultPrevented || !(event.target instanceof Element)) return
  if (isSwitchedOff(event.target) || under(event.target, (kind, handler) => (event.touches.length > 1 && /Pinch|Rotation/.test(kind)) || (kind !== 'Native' && kind !== 'Hover' && isActive(handler) && !goesWithScrolling(handler))).length) event.preventDefault()
}, { passive: false })

// Versions that go by touches don't hear that the browser scrolls with one, and would take it for a tap.
document.addEventListener('pointercancel', ({ target, pointerType }) => {
  if (pointerType === 'touch' && target instanceof Element) for (const handler of under(target, (kind, handler) => kind !== 'Native' && !goesWithScrolling(handler))) if ((handler.currentState ?? handler.state) === 2) handler.fail()
})

// A trackpad tells of a pinch, and not of fingers. These two are made up.
const ids = [70001, 70002], proto = Element.prototype
for (const [name, answer] of [['setPointerCapture'], ['releasePointerCapture'], ['hasPointerCapture', true]]) {
  const real = proto[name]
  proto[name] = function (id) { return ids.includes(id) ? answer : real.call(this, id) }
}
let pinch, timer
const end = () => { if (pinch) { const last = pinch; pinch = undefined; send('pointerup', last) } }
function send(type, { target, x, y, apart, angle }) {
  for (const [index, pointerId] of ids.entries()) {
    const side = index ? 1 : -1
    target.dispatchEvent(new PointerEvent(type, { pointerId, pointerType: 'pen', isPrimary: !index, bubbles: true, cancelable: true, clientX: x + side * Math.cos(angle) * apart, clientY: y + side * Math.sin(angle) * apart, buttons: type === 'pointerup' ? 0 : 1, button: type === 'pointermove' ? -1 : 0, pressure: 0.5 }))
  }
}
/** `scale` and `angle` are since the start. */
function turn(event, scale, angle = 0) {
  if (event.defaultPrevented) return
  if (!pinch) {
    const view = under(event.target, kind => /Pinch|Rotation/.test(kind))[0]?.delegate.view
    if (!view) return
    event.preventDefault()
    if (Math.abs(Math.log(scale)) < 0.02 && Math.abs(angle) < 0.02) return
    const box = view.getBoundingClientRect(), { clientX: x, clientY: y, target } = event, side = scale > 1 ? -1 : 1, apart = Math.max(30, Math.min(110, x - box.left - 2, box.right - x - 2) - (side > 0 ? 26 : 0))
    pinch = { target, x, y, angle: 0, apart: apart + side * 26 }
    send('pointerdown', pinch)
    // It takes this far for it to be taken for a pinch, in two steps.
    for (const more of [9, 0]) send('pointermove', Object.assign(pinch, { apart: apart + side * more }))
    pinch.base = apart
    pinch.from = angle
  }
  event.preventDefault()
  send('pointermove', Object.assign(pinch, { apart: pinch.base * scale, angle: angle - pinch.from }))
}
let sum = 0
addEventListener('wheel', event => {
  if (!event.ctrlKey || !(event.target instanceof Element)) return
  turn(event, Math.exp(sum -= Math.max(-50, Math.min(50, event.deltaY)) / 100))
  clearTimeout(timer)
  timer = setTimeout(() => { sum = 0; end() }, 160)
}, { passive: false })
// Safari's own, which it also has for real fingers.
if (!navigator.maxTouchPoints) {
  for (const type of ['gesturestart', 'gesturechange']) addEventListener(type, event => turn(event, event.scale, event.rotation * Math.PI / 180), { passive: false })
  addEventListener('gestureend', end)
}
