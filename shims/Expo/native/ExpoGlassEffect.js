// Liquid Glass, as a layer behind what is in the view.
import { forwardRef } from 'react'
import { View, useColorScheme } from 'react-native'
import { css, cssColor, look } from '../kit/style'
import { glass } from '../made-for'

css(`
.mw-pane{position:absolute!important;inset:0;border-radius:inherit;transition:opacity .35s}
.mw-pane.off{opacity:0;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}
:has(>.mw-pane.touch){transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
:active:has(>.mw-pane.touch){transform:scale(1.04)}
`)
const GlassView = forwardRef(function GlassView({ glassEffectStyle = 'regular', tintColor, isInteractive, colorScheme = 'auto', children, ...props }, ref) {
  const own = useColorScheme(), { style, animate = true, animationDuration = 0.35 } = typeof glassEffectStyle === 'string' ? { style: glassEffectStyle } : glassEffectStyle ?? {}
  return (
    <View {...props} ref={ref}>
      {glass ? <div className={look(colorScheme === 'auto' ? own : colorScheme)} style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none' }}><div className={`mw-pane mw-glass ${style === 'clear' ? 'clear' : style === 'none' ? 'off' : ''}`} style={{ transitionDuration: animate ? `${animationDuration}s` : '0s', ...(tintColor && { backgroundColor: `color-mix(in srgb,${cssColor(tintColor)} ${style === 'clear' ? 40 : 75}%,transparent)` }) }} /></div> : null}
      {glass && isInteractive ? <span className="mw-pane touch" style={{ pointerEvents: 'none' }} /> : null}
      {children}
    </View>
  )
})
export const views = { GlassView, GlassContainer: forwardRef(({ spacing, ...props }, ref) => <View {...props} ref={ref} />) }
export default { isLiquidGlassAvailable: glass, isGlassEffectAPIAvailable: glass }
