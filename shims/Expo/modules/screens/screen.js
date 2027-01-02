import { scheme, turn } from '../../phone'
import StatusBar from '../../react-native/StatusBar'

export const call = (handler, nativeEvent = {}) => {
  const listener = typeof handler === 'function' ? handler : handler?.__getHandler?.()
  listener?.({ nativeEvent, persist() {}, preventDefault() {}, stopPropagation() {} })
}
export const isModal = ({ stackPresentation = 'push' }) => stackPresentation !== 'push'
/** One screen: its element, its bar, and what the app says of it. */
export class Screen {
  constructor() { this.props = {}; this.element = null; this.bar = null; this.header = null; this.heights = new Set() }
  get hasBar() { return !!this.header && !this.header.hidden }
  say(name, event) { call(this.props[name], event) }
  /** Tells how high the bar is, now and whenever that changes. */
  onHeight(listener) { this.heights.add(listener); listener(this.headerHeight ?? 0); return () => this.heights.delete(listener) }
}

const styles = { light: 'light-content', dark: 'dark-content' }
/** The screens in front that say something of the clock or how the phone is held. */
const front = []
let turned = false
function showTraits() {
  const entry = [...front].reverse().find(({ props }) => props.statusBarStyle != null || props.statusBarHidden != null)?.props
  if (showTraits.entry) { StatusBar.popStackEntry(showTraits.entry); showTraits.entry = undefined }
  if (entry) {
    const style = entry.statusBarStyle === 'inverted' ? (scheme() === 'dark' ? 'dark' : 'light') : entry.statusBarStyle
    showTraits.entry = StatusBar.pushStackEntry({ barStyle: styles[style], hidden: entry.statusBarHidden })
  }
  // One that doesn't say how it wants the phone leaves that to the screen it is in, or that it is presented by.
  let one = front.findLast(screen => !front.some(({ outer }) => outer === screen))
  while (one && !one.props.screenOrientation) one = (isModal(one.props) && one.stack.top) || one.outer
  const wanted = one?.props.screenOrientation
  if (wanted && !['default', 'all', 'inherit'].includes(wanted)) { turned = true; turn(/^landscape/.test(wanted) ? 'landscape' : 'portrait') }
  else if (turned) { turned = false; turn() }
}
export const inFront = (screen, isIn) => {
  const at = front.indexOf(screen)
  if (isIn && at < 0) front.push(screen)
  else if (!isIn && at >= 0) front.splice(at, 1)
  else if (!isIn) return
  showTraits()
}
