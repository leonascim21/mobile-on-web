import { Children, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { View } from './index'
import { setBar } from './Keyboard'

// Shown at the bottom while the field it belongs to has the focus: that is where it sits on top of a keyboard that covers nothing.
let focused
const listeners = new Set()
const tell = id => { focused = id; for (const listener of listeners) listener(id) }

/** Says which of them a field wants. */
export function useAccessory(host, id) {
  useEffect(() => {
    const node = host.current
    if (!id) return
    const focus = () => tell(id), blur = ({ relatedTarget }) => { if (focused === id && !relatedTarget?.closest('.ios-accessory')) tell() }
    node.addEventListener('focus', focus)
    node.addEventListener('blur', blur)
    if (document.activeElement === node) focus()
    return () => { node.removeEventListener('focus', focus); node.removeEventListener('blur', blur); if (focused === id) tell() }
  }, [id])
}

export default function InputAccessoryView({ nativeID, backgroundColor, style, children }) {
  const [id, setId] = useState(focused), bar = useRef(null), isHidden = !Children.count(children) || (nativeID && id !== nativeID)
  useLayoutEffect(() => { listeners.add(setId); return () => listeners.delete(setId) }, [])
  useLayoutEffect(() => {
    if (isHidden) return
    const sizes = new ResizeObserver(() => setBar(bar.current.offsetHeight))
    sizes.observe(bar.current)
    return () => { sizes.disconnect(); setBar(0) }
  }, [isHidden])
  if (isHidden) return null
  return createPortal(<div ref={bar} className="ios-accessory" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 90000 }} onMouseDown={event => { if (!event.target.closest('input, textarea')) event.preventDefault() }}>
    <View style={[{ backgroundColor, paddingBottom: 'env(safe-area-inset-bottom)' }, style]}>{children}</View>
  </div>, document.querySelector('#app'))
}
