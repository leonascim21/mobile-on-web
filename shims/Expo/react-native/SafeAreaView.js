import { forwardRef, useLayoutEffect, useRef, useState } from 'react'
import useMergeRefs from 'real:react-native-web/dist/modules/useMergeRefs'
import { insetsOf, onInsets } from '../modules/screens/insets'
import View from './View'

// As in iOS only what bars cover of this view counts, so that one below a header or in another one gets nothing at the top. It is
// set in place of the padding an app gives it, which iOS ignores.
const SafeAreaView = forwardRef(({ style, emulateUnlessSupported, ...others }, forwardedRef) => {
  const host = useRef(null), [room, setRoom] = useState()
  useLayoutEffect(() => {
    const look = () => {
      const node = host.current
      if (!node.offsetWidth && !node.offsetHeight) return
      const { top, left, bottom, right } = insetsOf(node)
      setRoom(now => (now && now.paddingTop === top && now.paddingLeft === left && now.paddingBottom === bottom && now.paddingRight === right ? now : { paddingTop: top, paddingLeft: left, paddingBottom: bottom, paddingRight: right }))
    }
    look()
    const sizes = new ResizeObserver(look), stop = onInsets(look)
    sizes.observe(host.current)
    return () => { sizes.disconnect(); stop() }
  }, [])
  return <View {...others} ref={useMergeRefs(host, forwardedRef)} style={[style, room]} />
})
SafeAreaView.displayName = 'SafeAreaView'
export default SafeAreaView
