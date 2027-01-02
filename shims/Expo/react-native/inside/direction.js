// An app that starts on the right, as in Arabic and Hebrew. Rows, text and what slides in then do so as well, and like React Native
// this has `left` and `right` change places in styles. An app that never does is left alone: see src/expo/direction.ts.
import { LocaleProvider, getLocaleDirection, useLocaleContext as useReal } from 'real:react-native-web/dist/modules/useLocale'
import { direction } from '../../made-for'

const key = 'react-native-direction'
// Also in the history, because a page in a frame can be kept from the storage, and an app that starts itself again would do so forever.
let kept = {}, isThere = false, isSet
try { kept = JSON.parse(localStorage.getItem(key)) ?? {} } catch { /* See above. */ }
kept = { ...history.state?.[key], ...kept }

const isWanted = () => kept.force ?? (direction.isForced || (kept.allow !== false && direction.languages.includes(navigator.language.split('-')[0].toLowerCase())))
/** Once there is a screen it stays as it is until the app starts again, as on a phone. */
export const isRTL = () => {
  if (!direction.canTurn || isThere) return isSet ?? false
  const next = isWanted()
  if (next !== isSet) { isSet = next; if (next) document.documentElement.dir = 'rtl'; else document.documentElement.removeAttribute('dir') }
  return next
}
if (direction.canTurn) {
  isRTL()
  new MutationObserver((_, observer) => { isRTL(); isThere = true; observer.disconnect() }).observe(document.querySelector('#root'), { childList: true })
}
export const swaps = () => kept.swap !== false
export function keep(next) {
  kept = { ...kept, ...next }
  isRTL()
  try {
    history.replaceState({ ...history.state, [key]: kept }, '')
    localStorage.setItem(key, JSON.stringify(kept))
  } catch { /* Then it only lasts until the page is closed. */ }
}

const fromTheRight = { direction: 'rtl', locale: 'ar' }
/** What react-native-web asks for the direction, which here goes by the app's. */
export const useLocaleContext = () => { const found = useReal(); return isRTL() && (found.locale === 'en-US' || found.direction === 'auto') ? fromTheRight : found }
export { getLocaleDirection, LocaleProvider }

const sides = Object.fromEntries([['left', 'start'], ['right', 'end'], ...['Left', 'Right'].flatMap(side => {
  const other = side === 'Left' ? 'Start' : 'End'
  return [...['margin', 'padding'].map(name => [name + side, name + other]), ...['Color', 'Style', 'Width'].map(name => [`border${side}${name}`, `border${other}${name}`]), ...['Top', 'Bottom'].map(name => [`border${name}${side}Radius`, `border${name}${other}Radius`])]
})])
/** A style with `start` for `left`, which is the same thing unless an app turns that off. */
export function turned(style) {
  if (!direction.canTurn || !swaps()) return style
  const next = {}
  for (const name in style) {
    const side = sides[name]
    if (!side) next[name] = name === 'textAlign' ? { left: 'start', right: 'end' }[style[name]] ?? style[name] : style[name]
    else if (style[side] == null) next[side] = style[name]
  }
  return next
}
