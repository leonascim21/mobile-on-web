// Lines, areas and circles on a map.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { cssColor } from '../style'
import { metresAt, useShape } from './board'
import { project } from './world'

export const eventOf = nativeEvent => ({ nativeEvent, persist() {}, preventDefault() {}, stopPropagation() {}, isDefaultPrevented: () => false, isPropagationStopped: () => false })
export const color = (value, other) => (value === undefined || value === null ? other : cssColor(value))
/** Draws a line with the look that an app asks for. */
function strokeWith(ctx, { strokeWidth = 1, lineCap = 'round', lineJoin = 'round', miterLimit, lineDashPattern, lineDashPhase = 0 }, style) {
  if (!strokeWidth) return
  Object.assign(ctx, { lineWidth: strokeWidth, lineCap, lineJoin, strokeStyle: style, miterLimit: miterLimit ?? 10 })
  ctx.setLineDash(lineDashPattern?.length ? (lineDashPattern.length % 2 ? [...lineDashPattern, ...lineDashPattern] : lineDashPattern) : [])
  ctx.lineDashOffset = lineDashPhase
  ctx.stroke()
}
const tracePath = (path, points, isClosed) => { points.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y))); if (isClosed) path.closePath() }
const placed = new WeakMap()
/** The places of a list, which most apps keep the same one of. */
const worldOf = coordinates => { if (!coordinates) return []; if (!placed.has(coordinates)) placed.set(coordinates, coordinates.filter(Boolean).map(project)); return placed.get(coordinates) }

/** One of the things that are drawn on a map. `kind` gives how, and apps can change some of it without a new render. */
export const shapeOf = (name, make) => {
  const Shape = forwardRef(function Shape(props, ref) {
    const [extra, setExtra] = useState({}), all = { ...props, ...extra }, latest = useRef(all)
    latest.current = all
    useImperativeHandle(ref, () => ({ setNativeProps: next => setExtra(one => ({ ...one, ...next })) }), [])
    const { hit, ...shape } = make(all)
    useShape({ zIndex: all.zIndex ?? 0, id: all.id ?? all.identifier, hit: all.onPress && all.tappable !== false ? hit : undefined, tap: event => latest.current.onPress?.(event), ...shape })
    return null
  })
  Shape.displayName = name
  return Shape
}
const canvas = document.createElement('canvas').getContext('2d')
export const Polyline = shapeOf('Polyline', ({ coordinates, strokeColor = '#000', strokeColors, ...rest }) => ({
  action: 'polyline-press',
  draw(ctx, map) {
    const points = map.path(worldOf(coordinates))
    if (points.length < 2) return
    if (strokeColors?.length > 1) {
      for (let index = 1; index < points.length; index++) {
        const [from, to] = [points[index - 1], points[index]], shade = ctx.createLinearGradient(...from, ...to), at = index => color(strokeColors[Math.min(index, strokeColors.length - 1)])
        if (from[0] !== to[0] || from[1] !== to[1]) { shade.addColorStop(0, at(index - 1)); shade.addColorStop(1, at(index)) }
        ctx.beginPath()
        tracePath(ctx, [from, to])
        strokeWith(ctx, rest, shade)
      }
      return
    }
    ctx.beginPath()
    tracePath(ctx, points)
    strokeWith(ctx, rest, color(strokeColors?.[0] ?? strokeColor))
  },
  hit(x, y, map) { const path = new Path2D(); tracePath(path, map.path(worldOf(coordinates))); canvas.lineWidth = Math.max(rest.strokeWidth ?? 1, 30); return canvas.isPointInStroke(path, x, y) },
}))
export const Polygon = shapeOf('Polygon', ({ coordinates, holes, fillColor, strokeColor = '#000', ...rest }) => {
  const trace = map => { const path = new Path2D(); for (const one of [coordinates, ...(holes ?? [])]) tracePath(path, map.path(worldOf(one)), true); return path }
  return {
    action: 'polygon-press',
    draw(ctx, map) {
      ctx.beginPath()
      for (const one of [coordinates, ...(holes ?? [])]) tracePath(ctx, map.path(worldOf(one)), true)
      if (fillColor) { ctx.fillStyle = color(fillColor); ctx.fill('evenodd') }
      strokeWith(ctx, rest, color(strokeColor))
    },
    hit: (x, y, map) => canvas.isPointInPath(trace(map), x, y, 'evenodd'),
  }
})
export const Circle = shapeOf('Circle', ({ center, radius = 0, fillColor, strokeColor = '#000', ...rest }) => {
  const circle = map => [...map.at(center), radius / metresAt(center.latitude, map.zoom)]
  return {
    action: 'circle-press',
    draw(ctx, map) {
      if (!center) return
      ctx.beginPath()
      ctx.arc(...circle(map), 0, 2 * Math.PI)
      if (fillColor) { ctx.fillStyle = color(fillColor); ctx.fill() }
      strokeWith(ctx, rest, color(strokeColor))
    },
    hit: (x, y, map) => { if (!center) return false; const [a, b, far] = circle(map); return Math.hypot(x - a, y - b) < far },
  }
})
