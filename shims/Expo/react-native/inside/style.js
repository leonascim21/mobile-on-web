// Styles of React Native that CSS doesn't have, or has with another meaning, as on an iPhone.
import { both, partsOf } from './colors'
import { fontFor, weightFor } from './fonts'

const px = value => (typeof value === 'number' ? `${value}px` : value)
const list = value => (Array.isArray(value) ? value : [value])

/** A colour with some of it taken away, in both of its looks. */
const faded = (color, opacity) => {
  const fade = one => (opacity >= 1 ? one : `color-mix(in srgb, ${one} ${Math.round(opacity * 1000) / 10}%, transparent)`)
  return both(...partsOf(color).map(fade))
}

/** What a layer's shadow is in CSS. It has none until it gets an opacity, and Apple counts a blur from its middle. */
export function shadowOf({ shadowColor, shadowOffset, shadowOpacity, shadowRadius }) {
  if (!(shadowOpacity > 0)) return
  const { width = 0, height = 0 } = shadowOffset ?? { width: 0, height: -3 }
  return `${px(width)} ${px(height)} ${px(2 * (shadowRadius ?? 3))} ${faded(shadowColor ?? '#000', Number(shadowOpacity))}`
}

const boxShadow = value => list(value).map(one => (typeof one === 'string' ? one
  : [one.inset && 'inset', px(one.offsetX ?? 0), px(one.offsetY ?? 0), px(one.blurRadius ?? 0), px(one.spreadDistance ?? 0), one.color ?? '#000'].filter(Boolean).join(' '))).join(', ')

/** An iPhone only has these two filters. It leaves out all others. */
const filter = value => (typeof value === 'string' ? value.match(/(?:brightness|opacity)\([^)]*\)/g) ?? []
  : list(value).flatMap(one => Object.entries(one)).filter(([name]) => name === 'brightness' || name === 'opacity').map(([name, amount]) => `${name}(${amount})`)).join(' ') || undefined

const stops = all => all.map(({ color, positions }) => [color, ...(positions ?? []).map(px)].filter(Boolean).join(' ')).join(', ')
const gradient = ({ type, direction, shape, size, position, colorStops }) => {
  if (type !== 'radial-gradient') return `linear-gradient(${direction ? `${direction}, ` : ''}${stops(colorStops)})`
  const extent = size && typeof size === 'object' ? `${px(size.x)} ${px(size.y)}` : size
  const at = position && Object.entries(position).map(([side, value]) => `${side} ${px(value)}`).join(' ')
  return `radial-gradient(${[[shape, extent].filter(Boolean).join(' '), at && `at ${at}`].filter(Boolean).join(' ') || 'ellipse'}, ${stops(colorStops)})`
}
const backgroundImage = value => (typeof value === 'string' ? value : list(value).map(one => (typeof one === 'string' ? one : gradient(one))).join(', '))

/** A line can be thinner than a browser draws. */
const thin = /^(?:height|width|(?:min|max)(?:Height|Width)|border\w*Width|outlineWidth)$/
/** These do nothing on an iPhone, or nothing that shows here. */
const without = new Set(['elevation', 'textAlignVertical', 'verticalAlign', 'includeFontPadding', 'borderCurve', 'overlayColor', 'resizeMode', 'tintColor'])

export function forBrowser(style, pixels = globalThis.devicePixelRatio ?? 1) {
  const next = {}
  for (const name in style) {
    const value = style[name]
    if (value == null) next[name] = value
    else if (without.has(name) || name.startsWith('shadow')) continue
    else if (typeof value === 'number' && value > 0 && value < 1 && thin.test(name)) next[name] = Math.max(value, 1 / pixels)
    else if (name === 'fontFamily' && typeof value === 'string') {
      const { family, isKnown, weight, style: slant } = fontFor(value)
      next.fontFamily = family
      // A phone never makes up a bold or a slanted font. These here can lack what Apple's have, and do need that.
      next.fontSynthesis = isKnown ? 'weight style' : 'none'
      if (weight && style.fontWeight == null) next.fontWeight = weight
      if (slant && style.fontStyle == null) next.fontStyle = slant
    } else if (name === 'fontWeight') next.fontWeight = weightFor(value)
    // Without a growing part, it also doesn't shrink.
    else if (name === 'flex' && value <= 0) Object.assign(next, { flexGrow: 0, flexShrink: -value, flexBasis: 'auto' }, style.flexGrow != null && { flexGrow: style.flexGrow }, style.flexShrink != null && { flexShrink: style.flexShrink }, style.flexBasis != null && { flexBasis: style.flexBasis })
    else if (name === 'boxShadow') next.boxShadow = boxShadow(value)
    else if (name === 'filter' || name === 'dropShadow') next.filter = [style.dropShadow && `drop-shadow(${style.dropShadow})`, filter(style.filter ?? [])].filter(Boolean).join(' ') || undefined
    else if (name === 'backgroundImage' || name === 'experimental_backgroundImage') next.backgroundImage = backgroundImage(value)
    else if (name.startsWith('experimental_background')) next[name.replace('experimental_b', 'b')] = value
    else if (name === 'outlineWidth') Object.assign(next, { outlineWidth: value, outlineStyle: style.outlineStyle ?? 'solid', outlineColor: style.outlineColor ?? '#000' })
    else if (name === 'transform' && Array.isArray(value)) next.transform = value.map(one => (one.matrix?.length === 16 ? { matrix3d: one.matrix } : one))
    else next[name] = value
  }
  const shadow = shadowOf(style)
  if (shadow) next.boxShadow = next.boxShadow ? `${next.boxShadow}, ${shadow}` : shadow
  return next
}
