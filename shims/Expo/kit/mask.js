import { useEffect } from 'react'
import { snapshot } from '../modules/snapshot'

/** Only shows an element where the other one has something. A browser can take that from a picture, so one is made of it. */
export function useMask(shown, mask, isOn = true) {
  useEffect(() => {
    if (!isOn) return
    let isBusy = false, isStale = false, isGone = false
    const draw = async () => {
      if (isBusy) { isStale = true; return }
      isBusy = true
      do {
        isStale = false
        const { uri, width, height } = mask.current.offsetWidth ? await snapshot(mask.current) : {}
        if (isGone) return
        if (uri) Object.assign(shown.current.style, { maskImage: `url("${uri}")`, maskSize: `${width}px ${height}px`, maskRepeat: 'no-repeat', visibility: 'visible' })
      } while (isStale)
      isBusy = false
    }
    draw()
    document.fonts.ready.then(() => isGone || draw())
    const change = new MutationObserver(draw), size = new ResizeObserver(draw)
    change.observe(mask.current, { subtree: true, childList: true, attributes: true, characterData: true })
    size.observe(mask.current)
    return () => { isGone = true; change.disconnect(); size.disconnect() }
  }, [isOn])
}
