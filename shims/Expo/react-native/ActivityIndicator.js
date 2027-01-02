import { forwardRef } from 'react'
import { View } from './index'
import { css } from './system'

css(`
.ios-spinner { display: block; width: 100%; height: 100%; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; overflow: visible }
.ios-spinner path { opacity: .33 }
.ios-spinner.spinning path { animation: ios-spin 1s linear infinite }
@keyframes ios-spin { from { opacity: 1 } 50%, to { opacity: .33 } }
`)
/** Eight spokes, each lit for a while in its turn. `lit` is how many there are of a spinner that a pull winds up. */
export const Spinner = ({ isSpinning = true, lit = 8 }) => <svg className={`ios-spinner ${isSpinning ? 'spinning' : ''}`} viewBox="-10 -10 20 20" aria-hidden="true">
  {Array.from({ length: 8 }, (_, index) => <path key={index} d="M0 -4.75V-8.75" transform={`rotate(${index * 45})`} style={isSpinning ? { animationDelay: `${index / 8 - 1}s` } : { opacity: index < lit ? 0.33 + 0.47 * (1 - index / 8) : 0 }} />)}
</svg>

const sizes = { small: 20, large: 37 }
const ActivityIndicator = forwardRef(({ animating = true, hidesWhenStopped = true, color = '#999999', size = 'small', style, ...props }, ref) => {
  const side = sizes[size] ?? size
  return <View role="progressbar" aria-valuemax={1} aria-valuemin={0} {...props} ref={ref} style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
    <View style={[{ width: side, height: side, color: color ?? '#999999' }, !animating && hidesWhenStopped && { visibility: 'hidden' }]}><Spinner isSpinning={animating} /></View>
  </View>
})
ActivityIndicator.displayName = 'ActivityIndicator'
export default ActivityIndicator
