// Draws icons under the names of SF Symbols. Those of Apple can't be shipped, so they are similar ones from Lucide, at the
// size and with the weight that the real ones have.
import { useId } from 'react'
import { css, cssColor, font } from '../kit/style'
import { icons, symbols } from './data'

const strokes = { ultraLight: 0.35, thin: 0.5, light: 0.75, regular: 1, medium: 1.2, semibold: 1.45, bold: 1.7, heavy: 1.95, black: 2.2 }
const scales = { small: 0.79, medium: 1, large: 1.26 }
// The frame and the ink in it that most have, at 52 points.
const typical = [64, 62, 6.5, 4.5, 57, 57]

/** The name itself, or the longest part of it that there is an icon for. Without one it is a dashed square. */
function known(name) {
  const isFilled = /\.fill\b/.test(name)
  for (let one = name; one; one = one.slice(0, Math.max(one.lastIndexOf('.'), 0))) {
    if (isFilled && one !== name && Object.hasOwn(symbols, `${one}.fill`)) return `${one}.fill`
    if (Object.hasOwn(symbols, one)) return one
  }
  return 'square.dashed'
}

/** What is drawn for a symbol's name. */
export function symbolFor(name) {
  if (!name || typeof name !== 'string') return
  // A letter or number in a shape, such as `3.circle.fill`.
  const [, letter, shape, fill] = /^(\d{1,2}|[a-z])\.(circle|square)(\.fill)?$/.exec(name) ?? []
  if (letter && !Object.hasOwn(symbols, name)) return { ...symbolFor(shape), mode: fill ? 2 : 0, letter: letter.toUpperCase() }
  const [icon, mode = '0', ink, layer = '', colour = ''] = symbols[known(name)].split('|')
  return { icon: icons[icon], mode: +mode, ink: ink ? ink.split(' ').map(one => one / 2) : undefined, layer, colour }
}

/** The room a symbol takes next to text of that size. */
export function symbolSize(name, size = 17, scale = 'medium') {
  const symbol = symbolFor(name), [width, height] = symbol?.ink ?? typical, by = size / 52 * (scales[scale] ?? 1)
  return symbol ? { width: Math.round(width * by * 2) / 2, height: Math.round(height * by * 2) / 2 } : { width: 0, height: 0 }
}

/** Puts the icon where the ink of the real one is, with lines as thick as its own. */
function place({ icon, ink }, weight) {
  const [width, height, left, top, right, bottom] = ink ?? typical, [x0, y0, x1, y1] = icon[0].split(' ').map(Number)
  const across = Math.max(right - left, 0.5), down = Math.max(bottom - top, 0.5), factor = strokes[weight] ?? 1
  const stroke = Math.min(4.4 * factor, Math.min(across, down) * Math.max(factor, 1)), lineX = x1 - x0 - 2, lineY = y1 - y0 - 2
  const fitX = lineX > 0.01 ? Math.max((across - stroke) / lineX, 0) : Infinity, fitY = lineY > 0.01 ? Math.max((down - stroke) / lineY, 0) : Infinity
  const least = Math.min(fitX, fitY), even = Number.isFinite(least) ? least : 1, stretched = even * (ink ? 1.15 : 1)
  const scaleX = Math.min(Number.isFinite(fitX) ? fitX : even, stretched), scaleY = Math.min(Number.isFinite(fitY) ? fitY : even, stretched)
  return {
    width, height, line: stroke / Math.sqrt(scaleX * scaleY),
    transform: `translate(${(left + right) / 2 - (x0 + x1) / 2 * scaleX} ${(top + bottom) / 2 - (y0 + y1) / 2 * scaleY}) scale(${scaleX} ${scaleY})`,
  }
}

/** The colours of a symbol's two parts. Without them it has one. A missing second one is cut out of the first. */
function layersOf({ mode, layer, colour }, type, tint, palette) {
  if (type === 'multicolor') {
    const own = colour && cssColor(colour, true)
    return mode === 2 ? (layer === 'k' || layer === 's' ? own && [own] : [own || tint, '#fff']) : own && [own, own]
  }
  const level = mode === 2 ? (layer === 's' ? 100 : 25) : layer === 'o' ? 50 : 100
  if (level === 100) return
  const pick = at => (type === 'hierarchical' ? `color-mix(in srgb, ${tint} ${at}%, transparent)` : palette[Math.min(at === 100 ? 0 : at === 50 ? 1 : 2, palette.length - 1)])
  return layer === 'k' ? [pick(level)] : [pick(level), pick(100)]
}

css(`
@keyframes mw-bounce{0%,100%{transform:scale(1)}30%{transform:scale(1.22)}60%{transform:scale(.95)}}
@keyframes mw-bounce-down{0%,100%{transform:scale(1)}30%{transform:scale(.8)}60%{transform:scale(1.04)}}
@keyframes mw-pulse{50%{opacity:.35}}
@keyframes mw-scale{to{transform:scale(1.15)}}
@keyframes mw-scale-down{to{transform:scale(.86)}}
@keyframes mw-breathe{50%{transform:scale(1.12);opacity:.7}}
@keyframes mw-rotate{to{transform:rotate(360deg)}}
@keyframes mw-wiggle{20%,60%{transform:rotate(-9deg)}40%,80%{transform:rotate(9deg)}}
@keyframes mw-appear{from{transform:scale(.5);opacity:0}}
@keyframes mw-disappear{to{transform:scale(.5);opacity:0}}
`)
const effects = { bounce: 'mw-bounce .5s ease-in-out', pulse: 'mw-pulse 1.6s ease-in-out', variableColor: 'mw-pulse 1.4s ease-in-out', scale: 'mw-scale .25s ease-out both', breathe: 'mw-breathe 2.4s ease-in-out', rotate: 'mw-rotate 2s linear', wiggle: 'mw-wiggle .6s ease-in-out', appear: 'mw-appear .3s ease-out', disappear: 'mw-disappear .3s ease-in both', drawOn: 'mw-appear .4s ease-out', drawOff: 'mw-disappear .4s ease-in both' }
/** The animation of a symbol effect, which runs `count` times. */
export function effectOf(effect, { direction, count = 1, speed = 1 } = {}) {
  const animation = effects[effect]?.replace(/^(mw-(?:bounce|scale)) /, direction === 'down' ? '$1-down ' : '$1 ')
  return animation && `${animation.replace(/([\d.]+)s/, (_, time) => `${time / (speed || 1)}s`)} ${effect === 'scale' ? 1 : count}`
}

/**
 * `size` is that of the text it is with. `type` is how it is coloured, with `colors` for a palette. Everything else goes to the
 * element, and a size in its style wins.
 */
export function Icon({ name, size = 17, weight = 'regular', scale = 'medium', type = 'monochrome', color = 'currentColor', colors = [], resizeMode, style, ...rest }) {
  const id = useId(), symbol = symbolFor(name)
  if (!symbol) return null
  const { icon: [, container, others], mode, letter } = symbol, { width, height, line, transform } = place(symbol, weight)
  const palette = type === 'palette' && colors.length ? colors : undefined, main = palette?.[0] ?? color
  const layers = type === 'monochrome' || (type === 'palette' && !palette) ? undefined : layersOf(symbol, type, main, palette)
  const lines = (d, stroke, fill = 'none') => <path d={d} fill={fill} stroke={stroke} />, drawn = { transform, strokeWidth: line, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const front = color => (letter ? <text x="12" y="12" dy=".36em" textAnchor="middle" stroke="none" fill={color} style={{ font: `${/^(?:b|h|se)/.test(weight) ? 700 : 500} ${letter.length > 1 ? 10 : 12}px ${font}` }}>{letter}</text> : others && lines(others, color))
  const filled = layers?.[0] ?? main, inFront = (letter || others) && layers?.[1]
  return (
    <svg data-symbol={name} viewBox={`0 0 ${width} ${height}`} {...symbolSize(name, size, scale)} aria-hidden {...rest}
      preserveAspectRatio={resizeMode === 'scaleToFill' ? 'none' : resizeMode === 'scaleAspectFill' ? 'xMidYMid slice' : 'xMidYMid'} style={{ display: 'block', flexShrink: 0, overflow: 'visible', ...style }}>
      {mode ? (
        // Cut out of one area, as its lines would show on it if the colour is clear.
        <>
          <mask id={id} maskUnits="userSpaceOnUse" x="-20" y="-20" width="200" height="200"><g {...drawn}>{lines(mode === 1 ? container + others : container, '#fff', '#fff')}{mode === 2 && !inFront ? front('#000') : null}</g></mask>
          <rect x="-20" y="-20" width="200" height="200" fill={filled} mask={`url(#${id})`} pointerEvents="none" />
          {mode === 2 && inFront ? <g {...drawn}>{front(inFront)}</g> : null}
        </>
      ) : <g {...drawn}>{inFront || letter ? <>{lines(container, filled)}{front(inFront || filled)}</> : lines(container + others, filled)}</g>}
    </svg>
  )
}
