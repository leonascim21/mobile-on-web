// What has a shape (`aspectRatio`), as an iPhone draws it.
import { useLayoutEffect, useReducer, useState } from 'react'
import { shapedBy, shapeOf } from './layout'

export function useShape(host, style) {
  const { aspectRatio, position, width, height, flex, flexGrow, alignSelf } = style, [found, setFound] = useState(), [, look] = useReducer(count => count + 1, 0)
  const asked = aspectRatio != null && position !== 'absolute' && shapeOf(aspectRatio) > 0 ? [aspectRatio, width, height, flex, flexGrow, alignSelf].join() : undefined
  useLayoutEffect(() => {
    if (!asked) return
    const node = host.current, isHidden = () => !node.getClientRects().length
    if (isHidden()) {
      // As in a tab that isn't open. It only has a size once it is seen.
      const watcher = new ResizeObserver(() => { if (!isHidden()) look() })
      watcher.observe(node)
      return () => watcher.disconnect()
    }
    const parent = getComputedStyle(node.parentElement), from = [asked, parent.flexDirection, parent.alignItems].join()
    if (found?.from === from) return
    // What was right before isn't any more, and its size has to be seen without that.
    if (found) return setFound()
    const more = shapedBy(style, { width: node.offsetWidth, height: node.offsetHeight }, parent)
    if (more) setFound({ asked, from, more })
  })
  return found?.asked === asked ? found?.more : undefined
}
