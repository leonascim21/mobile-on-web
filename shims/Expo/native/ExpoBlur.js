// The materials of UIKit. How strong one is goes from nothing to all of its blur and its colour.
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { View, useColorScheme } from 'react-native'

/** Each with its blur, and its colour in the light and the dark. */
const materials = {
  UltraThin: [22, [255, 255, 255, 0.42], [37, 37, 37, 0.48]], Thin: [26, [250, 250, 250, 0.58], [37, 37, 37, 0.62]], '': [30, [250, 250, 250, 0.74], [37, 37, 37, 0.76]], Thick: [34, [250, 250, 250, 0.88], [37, 37, 37, 0.88]], Chrome: [24, [249, 249, 249, 0.8], [29, 29, 29, 0.8]],
}
const light = [30, [255, 255, 255, 0.3]], extraLight = [20, [247, 247, 247, 0.82]], dark = [20, [28, 28, 28, 0.73]]
/** The blur and the colour of a tint. */
export function materialOf(tint, isDark) {
  const [, kind, look] = /^system(UltraThin|Thin|Thick|Chrome|)Material(Light|Dark)?$/.exec(tint) ?? []
  if (kind !== undefined) { const [blur, day, night] = materials[kind]; return [blur, look ? (look === 'Dark' ? night : day) : isDark ? night : day] }
  return { light, extraLight, dark, prominent: isDark ? dark : extraLight }[tint] ?? (isDark ? dark : light)
}
function lookOf(tint = 'default', intensity = 50, isDark) {
  const [blur, [red, green, blue, alpha]] = materialOf(tint, isDark), part = Math.min(Math.max(Number(intensity) || 0, 0), 100) / 100, backdropFilter = part ? `blur(${blur * part}px) saturate(${1 + 0.8 * part})` : 'none'
  return { backgroundColor: `rgba(${red},${green},${blue},${alpha * part})`, backdropFilter, WebkitBackdropFilter: backdropFilter }
}

const BlurView = forwardRef(function BlurView({ tint, intensity, blurReductionFactor, blurMethod, experimentalBlurMethod, blurTargetId, ...props }, ref) {
  const box = useRef(), isDark = useColorScheme() === 'dark', now = useRef()
  // On the element itself, as an animation changes it there too.
  useLayoutEffect(() => {
    const element = box.current, draw = () => Object.assign(element.style, lookOf(now.current.tint, now.current.intensity, isDark))
    now.current = { tint, intensity }
    draw()
    element.setNativeProps = ({ style, ...rest }) => {
      const { intensity = now.current.intensity, tint = now.current.tint, ...others } = { ...style, ...rest }
      now.current = { intensity, tint }
      Object.assign(element.style, others)
      draw()
    }
  }, [tint, intensity, isDark])
  useImperativeHandle(ref, () => box.current)
  return <View {...props} ref={box} />
})
export const views = { default: BlurView, ExpoBlurView: BlurView, ExpoBlurTargetView: View }
export default {}
