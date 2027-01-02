import { forwardRef } from 'react'
import { View, useColorScheme } from 'react-native'
import { materialOf } from '../native/ExpoBlur'

const tints = { xlight: 'extraLight', extraDark: 'dark' }
/** Its colour stays the same, however much it blurs. */
export const BlurView = forwardRef(function BlurView({ blurType = 'dark', blurAmount = 10, blurRadius, downsampleFactor, overlayColor, reducedTransparencyFallbackColor, style, children, ...props }, ref) {
  const isDark = useColorScheme() === 'dark', tint = tints[blurType] ?? blurType.replace(/^(\w*?)[mM]aterial/, (_, kind) => `system${kind && kind[0].toUpperCase() + kind.slice(1)}Material`)
  const [, color] = materialOf(tint, isDark), backdropFilter = blurAmount > 0 ? `blur(${blurAmount}px) saturate(1.8)` : 'none'
  return (
    <View {...props} ref={ref} style={[{ backgroundColor: 'transparent' }, style]}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none', backgroundColor: `rgba(${color})`, backdropFilter, WebkitBackdropFilter: backdropFilter }} />
      {children}
    </View>
  )
})
export const VibrancyView = BlurView
