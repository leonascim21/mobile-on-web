import { forwardRef, useState } from 'react'
import { View } from 'react-native'
import { gradient } from './gradient'

const point = one => (Array.isArray(one) ? { x: one[0], y: one[1] } : one)

const LinearGradient = forwardRef(function LinearGradient({ colors = [], locations, start, end, useAngle, angle, angleCenter, style, children, onLayout, ...props }, ref) {
  const [size, setSize] = useState()
  const layout = event => {
    const { width, height } = event.nativeEvent.layout
    setSize(size => (size?.[0] === width && size[1] === height ? size : [width, height]))
    onLayout?.(event)
  }
  const image = size && gradient({ colors, locations, start: point(start), end: point(end), useAngle, angle, angleCenter: point(angleCenter) }, ...size)
  return (
    <View {...props} ref={ref} style={[{ zIndex: 0 }, style]} onLayout={layout}>
      <div style={{ position: 'absolute', inset: 0, zIndex: -1, borderRadius: 'inherit', pointerEvents: 'none', backgroundImage: image }} />
      {children}
    </View>
  )
})
export default LinearGradient
export { LinearGradient }
