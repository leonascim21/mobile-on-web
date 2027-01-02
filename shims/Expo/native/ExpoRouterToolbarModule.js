// The toolbar at the bottom of a screen that expo-router's Stack.Toolbar describes.
import { useContext, useLayoutEffect, useReducer, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Toolbar } from '../modules/screens/bar'
import { InScreen } from '../modules/screens/contexts'
import { asItem, described, Describes, Mark } from '../modules/screens/marks'

const asButton = one => (/Spacer$/.test(one.type) ? { type: one.type === 'fixedSpacer' ? 'spacing' : 'space', spacing: one.width ?? 8 }
  : { ...asItem(one), type: one.type, menu: one.kind === 'menu' ? { title: one.title, items: one.items.map(asItem) } : undefined, title: one.kind === 'menu' ? one.label : one.title, variant: one.barButtonItemStyle, badge: one.badgeConfiguration && { value: one.badgeConfiguration.value, style: one.badgeConfiguration }, view: one.view })

function RouterToolbarHostView({ children }) {
  const screen = useContext(InScreen), host = useRef(null), [, again] = useReducer(count => count + 1, 0)
  useLayoutEffect(again, [])
  const items = host.current ? described(host.current).filter(one => !one.hidden).map(asButton) : []
  return <div ref={host} style={{ display: 'contents' }}><Describes.Provider value={again}>{children}</Describes.Provider>{screen && items.length ? createPortal(<Toolbar items={items} screen={screen} />, screen.footHost) : null}</div>
}
const RouterToolbarItemView = ({ children, ...props }) => <Mark {...props} kind="item" view={children || undefined} />

export const views = { RouterToolbarHostView, RouterToolbarItemView }
export default {}
