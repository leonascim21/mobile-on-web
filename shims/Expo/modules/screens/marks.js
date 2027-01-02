// Buttons and menus that an app describes with components, for something else to draw: each leaves a mark in the page with what it is.
import { createContext, useContext, useLayoutEffect, useRef } from 'react'

const marks = new WeakMap()
/** Called when what is described changes. */
export const Describes = createContext(undefined)

export function Mark({ kind, children, ...props }) {
  const tell = useContext(Describes), mark = useRef(null)
  useLayoutEffect(() => { marks.set(mark.current, { ...props, kind }); tell?.() })
  useLayoutEffect(() => () => { tell?.() }, [])
  return <i ref={mark} data-mark hidden style={{ display: 'none' }}>{children}</i>
}

/** What is described inside of an element, in order, each with what is in it. */
export function described(element) {
  const found = []
  for (const child of element.children) {
    if (marks.has(child)) found.push({ ...marks.get(child), element: child, items: described(child) })
    else found.push(...described(child))
  }
  return found
}

const pictured = ({ icon, systemImageName = icon, xcassetName, image, imageRenderingMode }) => (systemImageName ? { type: 'sfSymbol', name: systemImageName } : xcassetName ? { type: 'xcasset', name: xcassetName } : image ? { [imageRenderingMode === 'original' ? 'imageSource' : 'templateSource']: image } : undefined)
/** As the menus here take it. */
export const asItem = one => ({
  ...one, title: one.title ?? one.label, icon: pictured(one), type: one.items.length ? 'submenu' : 'action', items: one.items.map(asItem), state: one.isOn ? 'on' : undefined, keepsMenuPresented: one.keepPresented, onPress: () => one.onSelected?.({ nativeEvent: {} }),
})
