// Views that change without React, as apps and packages have them do on a phone. In a browser a view no longer can, and some
// packages for the web do something else once it can. So whoever asks for it is given this, and the view itself doesn't have it.
import createReactDOMStyle from 'react-native-web/dist/exports/StyleSheet/compiler/createReactDOMStyle'
import preprocess from 'react-native-web/dist/exports/StyleSheet/preprocess'
import StyleSheet from '../StyleSheet'

const touches = { none: 'rn-none', 'box-none': 'rn-box-none', 'box-only': 'rn-box-only' }

/** Styles can also come without `style` around them. What is set stays until React has something else for it. */
export function change(node, { style, pointerEvents, scrollEnabled, editable, placeholder, ...others } = {}) {
  const next = { ...others, ...StyleSheet.flatten(style) }, touch = pointerEvents ?? next.pointerEvents
  delete next.pointerEvents
  if (touch !== undefined) {
    node.classList.remove('rn-through', ...Object.values(touches))
    node.style.pointerEvents = ''
    node.removeAttribute('pointerevents')
    if (touches[touch]) node.classList.add(touches[touch])
  }
  if (scrollEnabled !== undefined) node.setScrolls?.(scrollEnabled)
  if (editable !== undefined) node.readOnly = !editable
  if (placeholder !== undefined) node.placeholder = placeholder
  for (const name in next) if (next[name] == null && name in node.style) node.style[name] = ''
  const css = createReactDOMStyle(preprocess(next), true)
  for (const name in css) if (css[name] != null && name in node.style) node.style[name] = css[name]
}

/** What `view.setNativeProps` is on a phone. */
export default function changerOf(one) {
  if (typeof one?.setNativeProps === 'function') return one.setNativeProps.bind(one)
  // A list is changed by what scrolls in it.
  const node = one instanceof HTMLElement ? one : one?.getScrollableNode?.()
  return node instanceof HTMLElement ? given => change(node, given) : one?.setNativeProps
}
