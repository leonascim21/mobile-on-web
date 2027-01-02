import { useLayoutEffect, useRef } from 'react'
import { onScheme } from './Appearance'
import { setStatusBar } from '../phone'

// Those on the screen, the last one on top. Each only says what it has an opinion on.
let mounted = []
const fixed = { barStyle: 'default', hidden: false }
const draw = () => {
  const { barStyle, hidden } = Object.assign({}, fixed, ...mounted.map(({ current }) => Object.fromEntries(Object.entries(current).filter(([, value]) => value != null))))
  setStatusBar({ style: barStyle === 'light-content' ? 'light' : barStyle === 'dark-content' ? 'dark' : undefined, hidden })
}
onScheme(draw)

function StatusBar({ barStyle, hidden }) {
  const entry = useRef(null)
  // It keeps its place when it changes.
  useLayoutEffect(() => { entry.current = StatusBar.pushStackEntry(); return () => StatusBar.popStackEntry(entry.current) }, [])
  useLayoutEffect(() => { StatusBar.replaceStackEntry(entry.current, { barStyle, hidden }) }, [barStyle, hidden])
  return null
}
StatusBar.currentHeight = undefined
StatusBar.setBarStyle = barStyle => { fixed.barStyle = barStyle; draw() }
StatusBar.setHidden = hidden => { fixed.hidden = hidden; draw() }
StatusBar.pushStackEntry = (current = {}) => { const entry = { current }; mounted.push(entry); draw(); return entry }
StatusBar.popStackEntry = entry => { if (mounted.includes(entry)) mounted.splice(mounted.indexOf(entry), 1); draw() }
StatusBar.replaceStackEntry = (entry, current) => { entry.current = current; draw(); return entry }
// Where the bar is when it stands on its side, which no iPhone has.
StatusBar.getVerticalBarEdgeIOS = () => null
StatusBar.setBackgroundColor = StatusBar.setNetworkActivityIndicatorVisible = StatusBar.setTranslucent = () => {}
export default StatusBar
