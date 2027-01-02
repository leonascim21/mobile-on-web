import { glass } from '../made-for'
import Appearance, { onScheme } from './Appearance'

// What iOS draws itself over an app: alerts, action sheets, the share sheet. Plain elements, because they can come from anywhere.
export const font = '-apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif'
export const isDark = () => Appearance.getColorScheme() === 'dark'
/** The system's colours: [light, dark]. They changed with iOS 26. */
const colors = {
  blue: glass ? ['#0088ff', '#0091ff'] : ['#007aff', '#0a84ff'],
  red: glass ? ['#ff383c', '#ff4245'] : ['#ff3b30', '#ff453a'],
  green: ['#34c759', '#30d158'],
}
export const color = (name, dark = isDark()) => colors[name][dark ? 1 : 0]

/** Styles for what is drawn without react-native-web, and for what it can't say. */
export function css(text) { document.head.append(Object.assign(document.createElement('style'), { textContent: text })) }

export function h(tag, { style, ...props } = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props)
  Object.assign(element.style, style)
  element.append(...children.filter(one => one != null && one !== false))
  return element
}

css(`
.ios-layer { position: fixed; inset: 0; z-index: 100000; display: flex; flex-direction: column; align-items: center; justify-content: center; font: 17px/22px ${font}; color: #000; cursor: default; user-select: none; -webkit-user-select: none; touch-action: none; outline: none;
  --blue: ${colors.blue[0]}; --red: ${glass ? '#d83f38' : colors.red[0]}; --gray: #3c3c4399; --dim: #0003; --pressed: #0000001f }
.ios-layer.dark { color: #fff; --blue: ${colors.blue[1]}; --red: ${colors.red[1]}; --gray: #ebebf599; --dim: ${glass ? '#0000004d' : '#0000007a'}; --pressed: #ffffff26 }
.ios-layer::before { content: ""; position: absolute; inset: 0; background: var(--dim); opacity: var(--shown, 0); transition: opacity .25s }
.ios-layer > * { position: relative; box-sizing: border-box }
.ios-layer button { appearance: none; margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; outline: none }
.ios-layer button:focus-visible { box-shadow: inset 0 0 0 3px var(--blue) }
.ios-layer button:disabled { opacity: .4 }
.ios-glass { background: #f8f8fabd; -webkit-backdrop-filter: blur(12px) saturate(1.7); backdrop-filter: blur(12px) saturate(1.7); box-shadow: inset 0 0 0 .5px #ffffffb3, inset 0 1px 1px #ffffff80, 0 0 0 .5px #0000000d, 0 12px 48px #0000002e }
.dark .ios-glass { background: #262628bd; box-shadow: inset 0 0 0 .5px #ffffff2e, inset 0 1px 1px #ffffff14, 0 12px 48px #0006 }
.ios-layer .ios-pill { height: 48px; border-radius: 24px; background: #00000021; font-weight: 500; transition: background .15s }
.ios-layer.dark .ios-pill { background: #ffffff21 }
.ios-layer .ios-pill.pressed { background: #00000042 }
.ios-layer.dark .ios-pill.pressed { background: #ffffff40 }
`)

/** Whether the focus only moves because of something of ours, and the app shouldn't hear of it: it has no such thing on a phone. */
export let isQuiet = false
function quietly(work) {
  isQuiet = true
  try { work() } finally { isQuiet = false }
}

const open = []
/**
 * Puts `content` over everything, and returns what takes it away again. `onKey` gets the keys that are pressed meanwhile, `style`
 * is "light" or "dark" for one that doesn't go by the app's. `leave` is for how long the last movement takes.
 */
export function present(content, { style, label, role = 'dialog', onKey, onOutside, leave = 200 }) {
  const layer = h('div', { className: 'ios-layer', tabIndex: -1, role }, content), before = document.activeElement
  layer.ariaModal = 'true'
  if (label) layer.ariaLabel = label
  const look = () => layer.classList.toggle('dark', (style ?? (isDark() ? 'dark' : 'light')) === 'dark')
  const unfollow = onScheme(look)
  look()
  layer.addEventListener('click', event => { if (event.target === layer) onOutside?.() })
  // Not for the app below, and not only while something of ours has the focus.
  const keys = event => {
    if (open.at(-1) !== layer) return
    event.stopPropagation()
    if (onKey?.(event)) event.preventDefault()
  }
  document.addEventListener('keydown', keys, true)
  document.body.append(layer)
  open.push(layer)
  quietly(() => layer.focus({ preventScroll: true }))
  layer.getBoundingClientRect()
  layer.classList.add('shown')
  layer.style.setProperty('--shown', 1)
  return () => new Promise(resolve => {
    if (!open.includes(layer)) return
    open.splice(open.indexOf(layer), 1)
    unfollow()
    document.removeEventListener('keydown', keys, true)
    layer.classList.remove('shown')
    layer.classList.add('leaving')
    layer.style.setProperty('--shown', 0)
    layer.style.pointerEvents = 'none'
    if (before?.isConnected && (before.matches('input, textarea') || layer.contains(document.activeElement))) quietly(() => before.focus({ preventScroll: true }))
    setTimeout(() => { layer.remove(); resolve() }, leave)
  })
}

/** Buttons as in an alert: a finger can slide from one to the other, and the one where it lets go counts. Returns what takes the finger off them. */
export function slideOver(element, onPick) {
  let pressed, down = false
  const at = ({ clientX, clientY }) => {
    const found = document.elementFromPoint(clientX, clientY)?.closest('button')
    return found && element.contains(found) && !found.disabled ? found : undefined
  }
  const press = next => {
    if (next === pressed) return
    pressed?.classList.remove('pressed')
    next?.classList.add('pressed')
    pressed = next
  }
  element.addEventListener('pointerdown', event => {
    if (event.button || event.target.closest('input')) return
    down = true
    event.target.releasePointerCapture?.(event.pointerId)
    press(at(event))
  })
  // The focus stays where it is, in a field for example.
  element.addEventListener('mousedown', event => { if (!event.target.closest('input')) event.preventDefault() })
  element.addEventListener('pointermove', event => { if (down) press(at(event)) })
  element.addEventListener('pointerleave', () => press(undefined))
  for (const name of ['pointerup', 'pointercancel']) element.addEventListener(name, event => {
    if (!down) return
    down = false
    const chosen = name === 'pointerup' ? pressed : undefined
    press(undefined)
    if (chosen) onPick(chosen)
  })
  // By a keyboard or a screen reader.
  element.addEventListener('click', event => {
    const chosen = event.target.closest('button')
    if (!event.detail && chosen && !chosen.disabled) onPick(chosen)
  })
  return () => { down = false; press(undefined) }
}
