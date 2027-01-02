import { View } from 'react-native'
import { useLook, cssColor } from '../kit/style'
import { effectOf, Icon } from '../symbols'

function SymbolView({ name, tint, tintColor, colors, type, weight, scale, resizeMode, animated, animationSpec: spec, style, size: _, fallback: __, ...rest }) {
  const look = useLook(), color = cssColor(tint ?? tintColor) ?? 'var(--blue)', { effect, variableAnimationSpec: variable, repeating, repeatCount, speed } = spec ?? {}
  const animation = animated && spec ? effectOf(variable ? 'variableColor' : effect?.type, { direction: effect?.direction, speed, count: variable || repeating ? 'infinite' : repeatCount ?? 1 }) : undefined
  // Not fitted to the view, a symbol is as tall as next to text of 14 points.
  const isFree = /^(?:center|top|bottom|left|right)/.test(resizeMode), full = isFree ? { size: 14 } : { width: '100%', height: '100%' }
  const place = { justifyContent: /left/i.test(resizeMode) ? 'flex-start' : /right/i.test(resizeMode) ? 'flex-end' : 'center', alignItems: /^top/.test(resizeMode) ? 'flex-start' : /^bottom/.test(resizeMode) ? 'flex-end' : 'center' }
  return (
    <View {...rest} style={[{ alignItems: 'stretch', justifyContent: 'center' }, style]}>
      <div className={look} style={{ flex: 1, display: 'flex', minHeight: 0, animation, ...isFree && place }} key={JSON.stringify(spec)}>
        <Icon name={name} type={type} weight={weight === 'unspecified' ? undefined : weight} scale={scale} color={color} colors={(colors ?? []).map(one => cssColor(one))} resizeMode={resizeMode} {...full} />
      </div>
    </View>
  )
}

export const views = { default: SymbolView }
export default {}
