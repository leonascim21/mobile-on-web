import { useLayoutEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { cssColor } from '../kit/style'
import { gradient } from '../modules/gradient'

const point = given => (given ? { x: given[0], y: given[1] } : undefined)
function LinearGradient({ colors, locations, startPoint, endPoint, style, dither, children, ...props }) {
  const box = useRef(), [[width, height], setSize] = useState([0, 0])
  useLayoutEffect(() => {
    const measure = () => { if (box.current) { const { offsetWidth, offsetHeight } = box.current; setSize(now => (now[0] === offsetWidth && now[1] === offsetHeight ? now : [offsetWidth, offsetHeight])) } }, observer = new ResizeObserver(measure)
    measure()
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  const backgroundImage = width && colors?.length ? gradient({ colors: colors.map(one => cssColor(one) ?? 'transparent'), locations, start: point(startPoint), end: point(endPoint) }, width, height) : undefined
  return <View {...props} ref={box} style={[style, { backgroundImage }]}>{children}</View>
}
export const views = { default: LinearGradient }
export default {}
