// A chart as Swift Charts draws it: lines across, with their numbers on the right, and names below.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cssColor } from '../../kit/style'
import { ticks } from './ticks'
import { view } from './modifiers'

const palette = ['var(--blue)', 'var(--green)', 'var(--orange)', 'var(--purple)', 'var(--red)', 'var(--cyan)', 'var(--yellow)', 'var(--indigo)']
const mark = (kind, x, y, size, color, key) => (kind === 'square' ? <rect key={key} x={x - size / 2} y={y - size / 2} width={size} height={size} fill={color} /> : kind === 'diamond' ? <path key={key} d={`M${x} ${y - size * 0.65}l${size * 0.65} ${size * 0.65}l${-size * 0.65} ${size * 0.65}l${-size * 0.65} ${-size * 0.65}z`} fill={color} /> : <circle key={key} cx={x} cy={y} r={size / 2} fill={color} />)

function slices(data, size, { innerRadius = 0, angularInset = 0, opacity = 1 } = {}) {
  const total = data.reduce((sum, one) => sum + Math.max(one.y, 0), 0) || 1, outer = size / 2, inner = Math.min(innerRadius <= 1 ? innerRadius * outer : innerRadius, outer - 1)
  let from = 0
  return data.map((one, index) => {
    const to = from + Math.max(one.y, 0) / total, gap = angularInset / outer / Math.PI / 2, angle = at => at * 2 * Math.PI - Math.PI / 2, point = (radius, at) => `${outer + radius * Math.cos(angle(at))} ${outer + radius * Math.sin(angle(at))}`
    const a = from + gap, b = Math.max(to - gap, a), isLarge = b - a > 0.5 ? 1 : 0, color = cssColor(one.color) ?? palette[index % palette.length]
    from = to
    if (b - a > 0.9999) return <g key={index} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={outer - inner}><circle cx={outer} cy={outer} r={(outer + inner) / 2} /></g>
    return <path key={index} fill={color} fillOpacity={opacity} d={inner ? `M${point(outer, a)}A${outer} ${outer} 0 ${isLarge} 1 ${point(outer, b)}L${point(inner, b)}A${inner} ${inner} 0 ${isLarge} 0 ${point(inner, a)}z` : `M${outer} ${outer}L${point(outer, a)}A${outer} ${outer} 0 ${isLarge} 1 ${point(outer, b)}z`} />
  })
}

export const ChartView = view(({ data = [], type = 'line', showGrid = true, animate, showLegend, referenceLines = [], lineStyle = {}, pointStyle = {}, areaStyle = {}, barStyle = {}, pieStyle, rectangleStyle = {}, ruleStyle = {} }) => {
  const box = useRef(), [{ width, height }, setSize] = useState({ width: 0, height: 0 }), [isShown, setShown] = useState(!animate)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => setSize({ width, height }))
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => { const frame = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(frame) }, [])
  const main = 'var(--tint)', legend = showLegend ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 12, lineHeight: '16px', color: 'var(--label2)' }}>{data.map((one, index) => <span key={index} style={{ display: 'flex', alignItems: 'center', gap: 4 }}><i style={{ width: 8, height: 8, borderRadius: 4, background: cssColor(one.color) ?? (type === 'pie' ? palette[index % palette.length] : main) }} />{one.x}</span>)}</div> : null
  let drawn = null
  if (width && height && type === 'pie') { const size = Math.min(width, height); drawn = <g transform={`translate(${(width - size) / 2} ${(height - size) / 2})`} style={{ opacity: isShown ? 1 : 0, transition: 'opacity .5s' }}>{slices(data, size, pieStyle)}</g> } else if (width && height && data.length) {
    const steps = ticks(Math.min(0, ...data.map(one => one.y), ...referenceLines.map(one => one.y)), Math.max(...data.map(one => one.y), ...referenceLines.map(one => one.y))), low = steps[0], high = steps.at(-1)
    const isNumeric = data.every(one => typeof one.x === 'number') && type !== 'bar' && type !== 'rectangle', from = Math.min(...data.map(one => one.x)), to = Math.max(...data.map(one => one.x)), labels = showGrid ? Math.max(...steps.map(one => one.toLocaleString().length)) * 6.5 + 6 : 0
    const wide = width - labels, tall = height - (showGrid ? 18 : 0), names = [...new Set(data.map(one => one.x))], band = wide / (names.length || 1), atX = x => (isNumeric ? (x - from) / (to - from || 1) * wide : (names.indexOf(x) + 0.5) * band), atY = y => tall - (y - low) / (high - low || 1) * tall
    const line = data.map((one, index) => `${index ? 'L' : 'M'}${atX(one.x)} ${atY(one.y)}`).join(''), across = isNumeric ? ticks(from, to).filter(one => one >= from && one <= to) : names, skip = isNumeric ? 1 : Math.ceil(across.length * 34 / wide), grid = { stroke: 'var(--separator)', strokeWidth: 0.5 }
    const grow = { transformOrigin: `0 ${atY(0)}px`, transform: isShown ? 'none' : 'scaleY(0)', transition: 'transform .6s cubic-bezier(.3,1,.5,1)' }
    drawn = (
      <>
        {showGrid ? <g fontSize="11" fill="var(--label2)">{steps.map(one => <g key={one}><line x1="0" x2={wide} y1={atY(one)} y2={atY(one)} {...grid} /><text x={wide + 5} y={Math.max(atY(one) + 4, 9)}>{one.toLocaleString()}</text></g>)}{across.map((one, index) => (index % skip ? null : <g key={one}><line x1={isNumeric ? atX(one) : index * band} x2={isNumeric ? atX(one) : index * band} y1="0" y2={tall + 4} {...grid} strokeDasharray="2 2" /><text x={atX(one)} y={tall + 14} textAnchor={isNumeric ? (atX(one) < 8 ? 'start' : atX(one) > wide - 8 ? 'end' : 'middle') : 'middle'}>{one}</text></g>))}</g> : null}
        <g style={grow}>
          {type === 'bar' || type === 'rectangle' ? data.map((one, index) => { const size = Math.min(barStyle.width ?? (type === 'bar' ? band * 0.72 : band - 2), band), top = atY(Math.max(one.y, 0)); return <rect key={index} x={atX(one.x) - size / 2} y={top} width={size} height={Math.max(Math.abs(atY(one.y) - atY(0)), 0)} rx={(type === 'bar' ? barStyle : rectangleStyle).cornerRadius ?? 2} fill={cssColor(one.color ?? (type === 'rectangle' ? rectangleStyle.color : undefined)) ?? main} /> }) : null}
          {type === 'area' ? <path d={`${line}L${atX(data.at(-1).x)} ${atY(0)}L${atX(data[0].x)} ${atY(0)}z`} fill={cssColor(areaStyle.color) ?? main} /> : null}
          {type === 'line' ? <path d={line} fill="none" stroke={cssColor(lineStyle.color) ?? main} strokeWidth={lineStyle.width ?? 2} strokeDasharray={lineStyle.dashArray?.join(' ')} strokeLinecap="round" strokeLinejoin="round" /> : null}
          {type === 'point' || (type === 'line' && lineStyle.pointStyle) ? data.map((one, index) => mark((type === 'line' ? lineStyle : pointStyle).pointStyle, atX(one.x), atY(one.y), Math.sqrt((type === 'line' ? lineStyle : pointStyle).pointSize ?? 60), cssColor(one.color) ?? (type === 'line' ? cssColor(lineStyle.color) : undefined) ?? main, index)) : null}
        </g>
        {referenceLines.map((one, index) => <line key={index} x1="0" x2={wide} y1={atY(one.y)} y2={atY(one.y)} stroke={cssColor(one.color ?? ruleStyle.color) ?? 'var(--red)'} strokeWidth={ruleStyle.lineWidth ?? 1} strokeDasharray={ruleStyle.dashArray?.join(' ')} />)}
      </>
    )
  }
  return <div data-u="l" data-g="xy" role="img" style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 60 }}><div ref={box} style={{ flex: 1, minHeight: 0, position: 'relative' }}><svg width={width} height={height} style={{ position: 'absolute', overflow: 'visible' }}>{drawn}</svg></div>{legend}</div>
})
