import { forwardRef } from 'react'
import { glass } from '../made-for'
import { views } from '../native/ExpoGlassEffect'

export const isLiquidGlassSupported = glass
export const LiquidGlassView = forwardRef(({ effect, interactive, colorScheme, animated, animationDuration, ...props }, ref) => <views.GlassView {...props} ref={ref} glassEffectStyle={{ style: effect, animate: animated, animationDuration: animationDuration && animationDuration / 1000 }} isInteractive={interactive} colorScheme={colorScheme === 'system' ? 'auto' : colorScheme} />)
export const LiquidGlassContainerView = views.GlassContainer
