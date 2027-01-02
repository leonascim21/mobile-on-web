import dismissKeyboard from 'react-native-web/dist/modules/dismissKeyboard'
import { LayoutAnimation } from './index'

// The keyboard of a phone that has a real one connected, like the visitor's: it comes and goes, and covers nothing but for
// a bar of the app's own above it.
const listeners = new Map()
let shown, waiting, bar = 0
const emit = (name, event) => { for (const listener of [...listeners.get(name) ?? []]) listener(event) }

/** Whether this is something one types in, and the app's: the fields in the system's dialogs aren't. */
export const isField = node => !!node?.matches?.('textarea, [contenteditable=true], input:not([type=button], [type=checkbox], [type=color], [type=file], [type=radio], [type=range], [type=submit])') && !node.closest('.ios-layer')

function change(isShown) {
  const { innerWidth: width, innerHeight: height } = window, from = shown?.endCoordinates ?? { screenX: 0, screenY: height, width, height: 0 }, covered = isShown ? bar : 0, frame = { screenX: 0, screenY: height - covered, width, height: covered }
  const event = { duration: 250, easing: 'keyboard', startCoordinates: from, endCoordinates: frame, isEventFromThisApp: true }
  clearTimeout(waiting)
  if (isShown) shown = event
  emit('keyboardWillChangeFrame', event)
  emit(isShown ? 'keyboardWillShow' : 'keyboardWillHide', event)
  waiting = setTimeout(() => {
    if (!isShown) shown = undefined
    emit('keyboardDidChangeFrame', event)
    emit(isShown ? 'keyboardDidShow' : 'keyboardDidHide', event)
  }, event.duration)
}
let isUp = false
/** Looks whether the keyboard should be there now. It stays when the focus goes from one field to another. */
export function check() {
  const next = isField(document.activeElement)
  if (next !== isUp) change(isUp = next)
}
/** How high the bar above it is. */
export function setBar(height) {
  if (height === bar) return
  bar = height
  if (isUp && isField(document.activeElement)) change(true)
}
document.addEventListener('focusin', check)
document.addEventListener('focusout', () => setTimeout(check))

export default {
  addListener(name, listener) {
    if (!listeners.has(name)) listeners.set(name, new Set())
    const call = event => listener(event)
    listeners.get(name).add(call)
    return { remove: () => { listeners.get(name).delete(call) } }
  },
  removeAllListeners: name => { if (name) listeners.get(name)?.clear(); else listeners.clear() },
  removeListener() {},
  dismiss: () => { if (isField(document.activeElement)) document.activeElement.blur(); else dismissKeyboard() },
  isVisible: () => !!shown,
  metrics: () => shown?.endCoordinates,
  scheduleLayoutAnimation({ duration }) { if (duration) LayoutAnimation.configureNext({ duration, update: { duration, type: 'keyboard' } }) },
}
