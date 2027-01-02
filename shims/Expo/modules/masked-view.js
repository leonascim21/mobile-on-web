// Shows its children only where the other element has something, like an iPhone. A browser can take that from a picture, so one is made of it.
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { snapshot } from './snapshot'

export default function MaskedView({ maskElement, children, ...props }) {
  const mask = useRef(null), shown = useRef(null)
  useEffect(() => {
    let isBusy = false, isStale = false, isGone = false
    const draw = async () => {
      if (isBusy) { isStale = true; return }
      isBusy = true
      do {
        isStale = false
        if (!mask.current.offsetWidth) break
        const { uri, width, height } = await snapshot(mask.current)
        if (isGone) return
        const look = shown.current.style
        look.maskImage = look.webkitMaskImage = `url("${uri}")`
        look.maskSize = look.webkitMaskSize = `${width}px ${height}px`
        look.maskRepeat = look.webkitMaskRepeat = 'no-repeat'
        look.visibility = ''
      } while (isStale)
      isBusy = false
    }
    draw()
    document.fonts.ready.then(() => isGone || draw())
    const change = new MutationObserver(draw), size = new ResizeObserver(draw)
    change.observe(mask.current, { subtree: true, childList: true, attributes: true, characterData: true })
    size.observe(mask.current)
    mask.current.addEventListener('load', draw, true)
    return () => { isGone = true; change.disconnect(); size.disconnect() }
  }, [])
  const fill = { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column' }
  return (
    <View {...props}>
      <div ref={mask} aria-hidden style={{ ...fill, opacity: 0, pointerEvents: 'none' }}>{maskElement}</div>
      <div ref={shown} style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', visibility: 'hidden' }}>{children}</div>
    </View>
  )
}
