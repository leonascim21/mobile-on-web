// The native half of React Native's old drawing package, as drawings of the browser.
import { forwardRef, useId } from 'react'
import { View } from 'react-native'
import { part, pathOf } from '../kit/art-path'
import { cssColor } from '../kit/style'
import { provideViews } from '../react-native/NativeModules'

const shade = ([r, g, b, a]) => `rgba(${[r, g, b].map(one => Math.round(one * 255)).join(',')},${part(a)})`
/** What fills a shape: the name of it, and what has to be there for it. */
function brushOf(brush, id) {
  if (!brush) return ['none']
  const [kind, ...rest] = brush
  if (kind === 0) return [shade(rest)]
  if (kind === 3) { const [picture, x, y, width, height] = rest; return [`url(#${id})`, <pattern key="brush" id={id} patternUnits="userSpaceOnUse" {...{ x, y, width, height }}><image href={picture?.uri ?? picture} width={width} height={height} preserveAspectRatio="none" /></pattern>] }
  const from = kind === 1 ? 4 : 6, count = (rest.length - from) / 5, stops = Array.from({ length: count }, (_, index) => <stop key={index} stopColor={shade(rest.slice(from + index * 4, from + index * 4 + 4))} offset={rest[from + count * 4 + index]} />)
  if (kind === 1) { const [x1, y1, x2, y2] = rest; return [`url(#${id})`, <linearGradient key="brush" id={id} gradientUnits="userSpaceOnUse" {...{ x1, y1, x2, y2 }}>{stops}</linearGradient>] }
  const [fx, fy, rx, ry, cx, cy] = rest, tall = ry / rx || 1
  return [`url(#${id})`, <radialGradient key="brush" id={id} gradientUnits="userSpaceOnUse" cx={cx} cy={cy / tall} fx={fx} fy={fy / tall} r={rx} gradientTransform={`scale(1 ${tall})`}>{stops}</radialGradient>]
}
const common = ({ opacity, transform, shadow }) => {
  const [color, alpha, radius, x, y] = shadow ?? []
  return { opacity, transform: transform ? `matrix(${transform.join(' ')})` : undefined, style: shadow ? { filter: `drop-shadow(${x}px ${y}px ${radius / 2}px color-mix(in srgb, ${cssColor(color)} ${alpha * 100}%, transparent))` } : undefined }
}
const lineOf = ({ stroke, strokeWidth, strokeCap, strokeJoin, strokeDash }) => ({ stroke: stroke ?? 'none', strokeWidth, strokeLinecap: ['butt', 'round', 'square'][strokeCap], strokeLinejoin: ['miter', 'round', 'bevel'][strokeJoin], strokeDasharray: strokeDash?.join(' ') })
const nameFor = id => `art${id.replace(/\W/g, '')}`

provideViews({
  ARTSurfaceView: forwardRef(({ style, children, ...props }, ref) => <View {...props} ref={ref} style={style}><svg width="100%" height="100%" style={{ display: 'block' }}>{children}</svg></View>),
  ARTGroup({ children, clipping, ...props }) {
    const id = nameFor(useId())
    if (!clipping) return <g {...common(props)}>{children}</g>
    const [x, y, width, height] = clipping
    return <g {...common(props)}><clipPath id={id}><rect {...{ x, y, width, height }} /></clipPath><g clipPath={`url(#${id})`}>{children}</g></g>
  },
  ARTShape({ d, fill, ...props }) { const [paint, brush] = brushOf(fill, nameFor(useId())); return <g {...common(props)}>{brush}<path d={pathOf(d)} fill={paint} {...lineOf(props)} /></g> },
  ARTText({ frame, path, alignment, fill, ...props }) {
    const id = nameFor(useId()), [paint, brush] = brushOf(fill, `${id}b`), { font, lines = [] } = frame ?? {}, size = font?.fontSize ?? 12, line = size * 1.2, anchor = ['start', 'end', 'middle'][alignment], look = { fontFamily: font?.fontFamily, fontSize: size, fontWeight: font?.fontWeight, fontStyle: font?.fontStyle, textAnchor: anchor, fill: paint, ...lineOf(props) }
    return (
      <g {...common(props)}>
        {brush}
        {path ? <><path id={id} d={pathOf(path)} fill="none" /><text {...look}><textPath href={`#${id}`} startOffset={{ end: '100%', middle: '50%' }[anchor]}>{lines.join(' ')}</textPath></text></>
          : lines.map((text, index) => <text key={index} y={line * index + size * 0.95} {...look}>{text}</text>)}
      </g>
    )
  },
})
