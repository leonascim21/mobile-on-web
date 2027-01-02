import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { createPortal } from 'react-dom'
import { DeviceEventEmitter, View } from 'react-native'
import { provide, provideViews } from '../react-native/NativeModules'
import { fieldsNow, goTo, onTyping, typedIn } from './typing'

const numbers = new WeakMap()
let last = 0
const tagOf = field => { if (field && !numbers.has(field)) numbers.set(field, ++last); return numbers.get(field) ?? -1 }
const types = { email: 'email-address', numeric: 'number-pad', decimal: 'decimal-pad', tel: 'phone-pad', url: 'url', search: 'web-search' }
const duration = 250

/** Which field of all it is, for the arrows that go to the one before and after. */
function position(field) {
  const all = fieldsNow()
  DeviceEventEmitter.emit('KeyboardController::focusDidSet', { current: all.indexOf(field), count: all.length })
}

onTyping((field, before) => {
  if (field && before) return
  const event = { height: 0, duration, timestamp: Date.now(), target: tagOf(field ?? before), type: types[(field ?? before).inputMode] ?? 'default', appearance: document.documentElement.style.colorScheme === 'dark' ? 'dark' : 'light' }
  const tell = name => DeviceEventEmitter.emit(`KeyboardController::keyboard${name}`, event)
  tell(field ? 'WillShow' : 'WillHide')
  setTimeout(() => tell(field ? 'DidShow' : 'DidHide'), duration)
})

provide({
  KeyboardController: {
    setDefaultMode() {}, setInputMode() {}, preload() {}, setTranslucent() {}, addListener() {}, removeListeners() {},
    dismiss: keepFocus => { if (!keepFocus) typedIn()?.blur() },
    setFocusTo: goTo,
    viewPositionInWindow: async view => { const { x = 0, y = 0, width = 0, height = 0 } = view?.getBoundingClientRect?.() ?? {}; return { x, y, width, height } },
    getConstants: () => ({ keyboardBorderRadius: 26 }),
  },
})

const Controller = forwardRef(function KeyboardControllerView({ children, style, testID, enabled = true, ...calls }, ref) {
  const latest = useRef(), view = useRef(null)
  latest.current = { ...calls, enabled }
  const tell = (name, nativeEvent) => {
    if (!latest.current.enabled) return
    latest.current[name]?.({ nativeEvent })
    for (const handler of [calls.onKeyboardMoveReanimated, calls.onFocusedInputLayoutChangedReanimated].map(one => one?.workletEventHandler).concat(...view.current?.keyboardHandlers ?? [])) handler?.hear(name, nativeEvent)
  }
  const layout = field => {
    const { left: absoluteX, top: absoluteY, width, height } = field?.getBoundingClientRect() ?? {}
    tell('onFocusedInputLayoutChanged', { target: tagOf(field), parentScrollViewTarget: -1, layout: field ? { x: field.offsetLeft, y: field.offsetTop, width, height, absoluteX, absoluteY } : { x: 0, y: 0, width: 0, height: 0, absoluteX: 0, absoluteY: 0 } })
  }
  useImperativeHandle(ref, () => Object.assign(view.current, {
    synchronizeFocusedInputLayout: () => { layout(typedIn()); setTimeout(() => DeviceEventEmitter.emit('KeyboardController::layoutDidSynchronize')) },
  }), [])
  useEffect(() => {
    const stop = onTyping((field, before) => {
      if (field) { layout(field); position(field) }
      if (field && before) return
      const target = tagOf(field ?? before), to = field ? 1 : 0
      tell('onKeyboardMoveStart', { height: 0, progress: to, duration, target })
      for (const part of [0.25, 0.5, 0.75, 1]) setTimeout(() => tell('onKeyboardMove', { height: 0, progress: field ? part : 1 - part, duration, target }), duration * part)
      setTimeout(() => { tell('onKeyboardMoveEnd', { height: 0, progress: to, duration, target }); if (!field) layout(null) }, duration)
    })
    const typed = ({ target }) => { if (target === typedIn()) tell('onFocusedInputTextChanged', { text: target.value ?? target.textContent }) }
    const selected = () => {
      const field = typedIn(), { selectionStart: start, selectionEnd: end } = field ?? {}
      if (start != null) tell('onFocusedInputSelectionChanged', { target: tagOf(field), selection: { start: { x: 0, y: 0, position: start }, end: { x: 0, y: field.offsetHeight, position: end } } })
    }
    document.addEventListener('input', typed)
    document.addEventListener('selectionchange', selected)
    return () => { stop(); document.removeEventListener('input', typed); document.removeEventListener('selectionchange', selected) }
  }, [])
  return <View ref={view} style={style} testID={testID}>{children}</View>
})

const Over = ({ visible, children }) => visible && createPortal(<div style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'flex', flexDirection: 'column' }}>{children}</div>, document.body)
const Clip = ({ children, contentInsetTop = 0, contentInsetBottom = 0, style }) => <View style={[style, { paddingTop: contentInsetTop, paddingBottom: contentInsetBottom }]}>{children}</View>
// What goes onto the keyboard isn't there without one.
provideViews({ KeyboardControllerView: Controller, OverKeyboardView: Over, KeyboardExtender: () => null, ClippingScrollViewDecoratorView: Clip })
