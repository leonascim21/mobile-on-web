// A map that fingers and the mouse move. What is on it puts itself at its place each time the map moves.
import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { animate } from '../drag'
import { css, font } from '../style'
import { Icon } from '../../symbols'
import { position } from '../../native/system/place'
import { drawGround, drawNames, looks, visit } from './draw'
import { project, side, unproject } from './world'

css(`
.mw-map{position:absolute;inset:0;overflow:clip;border-radius:inherit;touch-action:none;outline:none;font-family:${font};-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.mw-map>canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.mw-map-items{position:absolute;inset:0;isolation:isolate;pointer-events:none}.mw-map-items>*{pointer-events:auto}.mw-map-items>.mw-map-place{position:absolute;left:0;top:0}
.mw-map-me{position:absolute;left:-11px;top:-11px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center}
.mw-map-me::before{content:"";position:absolute;inset:-26px;border-radius:50%;background:var(--me);opacity:.16;animation:mw-map-halo 2.4s ease-in-out infinite}
.mw-map-me::after{content:"";width:15px;height:15px;border-radius:50%;background:var(--me);animation:mw-map-dot 2.4s ease-in-out infinite}
@keyframes mw-map-halo{0%,100%{transform:scale(.72)}50%{transform:scale(1)}}@keyframes mw-map-dot{0%,100%{transform:scale(.88)}50%{transform:scale(1)}}
.mw-map-button{position:absolute;right:12px;width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;color:var(--blue)}
.mw-map-compass{font-size:13px;font-weight:600;color:var(--label)}.mw-map-compass::before{content:"";position:absolute;left:19px;top:3px;border:3px solid transparent;border-top:0;border-bottom:6px solid #ff3b30}
.mw-map-scale{position:absolute;font-size:10px;font-weight:600;color:var(--label);border-bottom:2px solid var(--label);text-align:right;line-height:13px;transition:opacity .3s;pointer-events:none;text-shadow:0 0 2px var(--background)}
.mw-map-legal{position:absolute;font-size:9px;font-weight:600;pointer-events:none;color:var(--label2);text-decoration:underline}
`)

/** The map that something is on. */
export const Board = createContext(null)

const turned = (x, y, angle) => { const sine = Math.sin(angle), cosine = Math.cos(angle); return [x * cosine - y * sine, x * sine + y * cosine] }
const radians = degrees => degrees * Math.PI / 180

/** The zoom at which a part of the world just fits, and its middle. `padding` is space that it stays out of. */
export function cameraFor({ latitude, longitude, latitudeDelta, longitudeDelta }, { width, height }) {
  const [x, y] = project({ latitude, longitude }), edge = side => project({ latitude: Math.min(Math.max(latitude + side * latitudeDelta / 2, -85), 85), longitude })[1], tall = Math.max(y - edge(1), edge(-1) - y) * 2
  return { x, y, zoom: Math.min(Math.log2(width / side / Math.max(longitudeDelta / 360, 1e-7)), Math.log2(height / side / Math.max(tall, 1e-7)), 20) }
}
/** What the middle of a view shows: a region as react-native-maps has it. */
function regionOf({ x, y, zoom }, { width, height }) {
  const scale = side * 2 ** zoom, centre = unproject(x, y)
  return { ...centre, latitudeDelta: unproject(x, Math.max(y - height / 2 / scale, 0)).latitude - unproject(x, Math.min(y + height / 2 / scale, 1)).latitude, longitudeDelta: Math.min(width / scale, 1) * 360 }
}
/** Metres that a point of the screen is wide. */
export const metresAt = (latitude, zoom) => 40075017 * Math.cos(radians(latitude)) / (side * 2 ** zoom)

export function makeBoard() {
  const map = {
    size: { width: 0, height: 0 }, x: 0.5, y: 0.5, zoom: 2, heading: 0, pitch: 0, items: new Set(), options: {},
    limit() {
      const { minZoom = 0, maxZoom = 20 } = map.options, { width, height } = map.size
      // No further out than the world is high, as on a phone.
      map.zoom = Math.min(Math.max(map.zoom, minZoom, Math.log2(Math.max(width * 0.6, height) / side)), maxZoom)
      const half = height / 2 / (side * 2 ** map.zoom)
      map.x = ((map.x % 1) + 1) % 1
      map.y = half >= 0.5 ? 0.5 : Math.min(Math.max(map.y, half), 1 - half)
      map.options.limit?.(map)
    },
    /** Where a place of the world is in the view. */
    point([x, y], shift = Math.round(x - map.x)) {
      const scale = side * 2 ** map.zoom, [a, b] = turned((x - shift - map.x) * scale, (y - map.y) * scale, -radians(map.heading))
      return [a + map.size.width / 2, b + map.size.height / 2]
    },
    at: coordinate => map.point(project(coordinate)),
    world(x, y) { const scale = side * 2 ** map.zoom, [a, b] = turned(x - map.size.width / 2, y - map.size.height / 2, radians(map.heading)); return [map.x + a / scale, map.y + b / scale] },
    coordinate: (x, y) => unproject(...map.world(x, y)),
    /** A line or the edge of an area, in one piece. */
    path: points => { const shift = points.length && Math.round(points[0][0] - map.x); return points.map(one => map.point(one, shift)) },
    /** Moves what is at a point of the view to another, and zooms and turns around it. */
    hold(from, [toX, toY]) {
      const scale = side * 2 ** map.zoom, [a, b] = turned(toX - map.size.width / 2, toY - map.size.height / 2, radians(map.heading))
      map.x = from[0] - a / scale
      map.y = from[1] - b / scale
    },
    changed() { map.frame ??= requestAnimationFrame(() => map.draw()) },
    draw(time = map.isDrawn ? 12 : 60) {
      map.frame = undefined
      const { canvas, size: { width, height }, options } = map
      if (!canvas || !width) return
      const scale = window.devicePixelRatio || 1, ctx = canvas.getContext('2d')
      if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) { canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale) }
      const colors = options.colors ?? looks.light
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.fillStyle = map.zoom < 8.5 ? colors.water : colors.land
      ctx.fillRect(0, 0, width, height)
      ctx.translate(width / 2, height / 2)
      ctx.rotate(-radians(map.heading))
      const view = { x: map.x, y: map.y, zoom: map.zoom, heading: map.heading, width, height }, isMissing = !options.isBare && drawGround(ctx, view, colors, time)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      const items = [...map.items].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
      if (!options.isBare && options.hasNames !== false) drawNames(ctx, view, map.point, colors, { hasShops: options.hasShops })
      for (const item of items) { ctx.save(); item.draw?.(ctx, map); ctx.restore(); item.place?.(map) }
      map.isDrawn = true
      if (isMissing) map.changed()
    },
    /** Tells that the map moved. */
    moved(isGesture) { map.limit(); map.changed(); map.options.onMove?.(isGesture) },
    began(isGesture) { if (map.isMoving) return; map.isMoving = true; map.options.onMoveStart?.(isGesture) },
    ended(isGesture) { if (!map.isMoving) return; map.isMoving = false; map.options.onMoveEnd?.(isGesture) },
    stop() { map.halt?.(); map.halt = undefined },
    add(item) { map.items.add(item); map.changed(); return () => { map.items.delete(item); map.changed() } },
    /** Goes somewhere, in a time. `around` is a point of the view that stays where it is. */
    go({ x = map.x, y = map.y, zoom = map.zoom, heading = map.heading, pitch = map.pitch }, time = 0, { around, isGesture = false, isStraight, done } = {}) {
      map.stop()
      if (!time || !map.size.width) {
        map.began(isGesture)
        Object.assign(map, { x, y, zoom, heading, pitch })
        map.moved(isGesture)
        map.ended(isGesture)
        return done?.()
      }
      const from = { x: map.x - Math.round(map.x - x), y: map.y, zoom: map.zoom, heading: map.heading, pitch: map.pitch }, turn = ((heading - from.heading) % 360 + 540) % 360 - 180, held = around && map.world(...around)
      // A long way goes out first and in again, as on a phone.
      const way = Math.hypot(x - from.x, y - from.y) * side * 2 ** Math.min(from.zoom, zoom) / map.size.width, hop = around || isStraight ? 0 : Math.min(Math.max(Math.log2(way / 1.6), 0), Math.max(Math.min(from.zoom, zoom) - 1, 0))
      map.began(isGesture)
      map.halt = animate(time, part => {
        const eased = part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2, size = from.zoom + (zoom - from.zoom) * eased - hop * Math.sin(Math.PI * part) ** 2
        Object.assign(map, { zoom: size, heading: ((from.heading + turn * eased) % 360 + 360) % 360, pitch: from.pitch + (pitch - from.pitch) * eased })
        if (around) map.hold(held, around)
        else Object.assign(map, { x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased })
        if (part === 1) Object.assign(map, around ? {} : { x, y, heading })
        map.moved(isGesture)
      }, () => { map.halt = undefined; map.ended(isGesture); done?.() })
    },
    region: () => regionOf(map, map.size),
  }
  return map
}

/** Lets fingers and the mouse move the map. */
function listen(element, map) {
  const fingers = new Map(), at = event => { const box = element.getBoundingClientRect(), scale = box.width / element.offsetWidth || 1; return [(event.clientX - box.left) / scale, (event.clientY - box.top) / scale] }
  let start, last = [], timer, isFar, tapped = 0
  /** Where the fingers are together, how far from each other and at which angle. */
  const grip = () => { const [a, b] = fingers.values(); return b ? { middle: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI } : { middle: a } }
  const restart = () => { const now = grip(); start = { ...now, count: fingers.size, held: map.world(...now.middle), zoom: map.zoom, heading: map.heading, isTurning: false }; last = [[...now.middle, performance.now()]] }
  const down = event => {
    if (event.button || map.isTaken || event.target.closest('.mw-map-button')) return
    map.stop()
    if (!fingers.size) isFar = map.wasFar = false
    fingers.set(event.pointerId, at(event))
    restart()
    clearTimeout(timer)
    if (fingers.size === 1) timer = setTimeout(() => { if (!isFar && !map.isTaken && fingers.size === 1) { map.wasFar = true; map.options.onHold?.(...start.middle) } }, 500)
  }
  const move = event => {
    if (!fingers.has(event.pointerId)) return
    fingers.set(event.pointerId, at(event))
    if (map.isTaken) return
    const now = grip(), { canScroll = true, canZoom = true, canRotate = true } = map.options
    if (!isFar) {
      if (Math.hypot(now.middle[0] - start.middle[0], now.middle[1] - start.middle[1]) < 6 && Math.abs((now.far ?? 0) - (start.far ?? 0)) < 6 && Math.abs(now.angle - start.angle || 0) < 8) return
      isFar = map.wasFar = true
      clearTimeout(timer)
      restart()
      if (canScroll || (canZoom && start.count > 1)) map.began(true)
      return
    }
    if (start.count > 1) {
      if (canZoom) map.zoom = start.zoom + Math.log2(now.far / start.far)
      const turn = ((now.angle - start.angle) % 360 + 540) % 360 - 180
      // Only after a clear turn, as fingers never stay at one angle.
      if (canRotate && !start.isTurning && Math.abs(turn) > 14) { start.isTurning = true; start.angle += Math.sign(turn) * 14 }
      if (canRotate && start.isTurning) { const heading = ((start.heading - (((now.angle - start.angle) % 360 + 540) % 360 - 180)) % 360 + 360) % 360; map.heading = heading < 6 || heading > 354 ? 0 : heading }
      map.limit()
    }
    if (!canScroll && start.count === 1) return
    map.hold(start.held, canScroll ? now.middle : start.middle)
    const time = performance.now()
    last = [...last.filter(one => time - one[2] < 90), [...now.middle, time]]
    map.options.onDrag?.(...now.middle)
    map.moved(true)
  }
  const up = event => {
    if (!fingers.delete(event.pointerId)) return
    clearTimeout(timer)
    if (fingers.size) return restart()
    if (!isFar || map.isTaken) return map.ended(true)
    const [fromX, fromY, from] = last[0], [toX, toY, to] = last.at(-1), time = Math.max(to - from, 1), speed = performance.now() - to > 60 ? [0, 0] : [(toX - fromX) / time, (toY - fromY) / time]
    if (start.count > 1 || Math.hypot(...speed) < 0.12 || map.options.canScroll === false) return map.ended(true)
    // It goes on for a while, and slows down.
    let now = performance.now(), frame = requestAnimationFrame(function next(time) {
      const passed = Math.max(time - now, 0), slower = 0.9965 ** passed
      now = time
      const held = map.world(0, 0)
      map.hold(held, [speed[0] * passed, speed[1] * passed])
      speed[0] *= slower
      speed[1] *= slower
      map.moved(true)
      if (Math.hypot(...speed) > 0.02) frame = requestAnimationFrame(next)
      else { map.halt = undefined; map.ended(true) }
    })
    map.halt = () => { cancelAnimationFrame(frame); map.ended(true) }
  }
  const click = event => {
    // What is on the map says itself what a tap on it does.
    if (map.wasFar || event.target.closest('.mw-map-button,.mw-map-items')) return
    const place = at(event), now = performance.now()
    if (now - tapped < 320) {
      tapped = 0
      map.options.onDoubleTap?.(...place)
      if (map.options.canZoom !== false && map.options.canZoomByTap !== false) map.go({ zoom: Math.min(map.zoom + 1, map.options.maxZoom ?? 20) }, 300, { around: place, isGesture: true })
      return
    }
    tapped = now
    map.options.onTap?.(...place)
  }
  let quiet
  const wheel = event => {
    if (map.options.canZoom === false) return
    event.preventDefault()
    event.stopPropagation()
    map.stop()
    const place = at(event), held = map.world(...place)
    map.began(true)
    map.zoom -= Math.max(Math.min(event.deltaY * (event.deltaMode ? 20 : 1), 120), -120) * (event.ctrlKey ? 0.01 : 0.004)
    map.limit()
    map.hold(held, place)
    map.moved(true)
    clearTimeout(quiet)
    quiet = setTimeout(() => map.ended(true), 160)
  }
  const all = [[element, 'pointerdown', down], [window, 'pointermove', move], [window, 'pointerup', up], [window, 'pointercancel', up], [element, 'click', click], [element, 'wheel', wheel]]
  for (const [target, name, listener] of all) target.addEventListener(name, listener, { passive: false })
  return () => { clearTimeout(timer); clearTimeout(quiet); for (const [target, name, listener] of all) target.removeEventListener(name, listener) }
}

const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000]

/**
 * The map itself. `start` gives where it is at first, once its size is known, and `controls` are `compass`, `scale` and `me`, with the
 * `inset` they keep from the edges. Everything else is in `options`, see above.
 */
export const MapBoard = forwardRef(function MapBoard({ start, options, controls = {}, hasUser, tint = 'var(--blue)', className, children, onReady }, ref) {
  const root = useRef(), canvas = useRef(), compass = useRef(), scale = useRef(), map = useRef()
  map.current ??= makeBoard()
  const board = map.current, { inset = {} } = controls
  Object.assign(board, { options })
  useImperativeHandle(ref, () => board, [board])
  useLayoutEffect(() => {
    const element = root.current
    board.canvas = canvas.current
    const measure = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      if (!width || !height || (width === board.size.width && height === board.size.height)) return
      const isFirst = !board.size.width
      board.size = { width, height }
      if (isFirst) Object.assign(board, start(board.size))
      board.limit()
      if (isFirst && board.zoom > 8) visit(unproject(board.x, board.y))
      board.draw()
      if (isFirst) onReady?.()
    }
    measure()
    const observer = new ResizeObserver(measure), stop = listen(element, board)
    observer.observe(element)
    return () => { observer.disconnect(); stop(); board.stop(); cancelAnimationFrame(board.frame); board.frame = undefined }
  }, [board])
  useEffect(() => { board.changed() })
  useEffect(() => {
    let zoom, timer
    return board.add({ place() {
      if (compass.current) { const isNorth = !board.heading; compass.current.style.cssText += `;opacity:${isNorth ? 0 : 1};pointer-events:${isNorth ? 'none' : 'auto'};transform:rotate(${-board.heading}deg)` }
      if (!scale.current) return
      const metres = metresAt(unproject(board.x, board.y).latitude, board.zoom), far = nice.findLast(one => one / metres < 110) ?? 1
      scale.current.style.width = `${far / metres}px`
      scale.current.textContent = far < 1000 ? `${far} m` : `${far / 1000} km`
      // Only while the map is zoomed.
      if (zoom !== undefined && Math.abs(zoom - board.zoom) > 0.001) { scale.current.style.opacity = 1; clearTimeout(timer); timer = setTimeout(() => { if (scale.current) scale.current.style.opacity = 0 }, 1200) }
      zoom = board.zoom
    } })
  }, [board])
  return (
    <div ref={root} className={`mw-map ${className}`}>
      <canvas ref={canvas} />
      <Board.Provider value={board}>
        <div className="mw-map-items">{children}{hasUser && <Me tint={tint} />}</div>
      </Board.Provider>
      {controls.scale && <div ref={scale} className="mw-map-scale" style={{ left: 16 + (inset.left ?? 0), top: 12 + (inset.top ?? 0), opacity: 0 }} />}
      {controls.me && <button className="mw-map-button mw-glass" style={{ color: 'var(--blue)', top: 12 + (inset.top ?? 0), right: 12 + (inset.right ?? 0) }} onClick={() => { const [x, y] = project(position()); board.go({ x, y, zoom: Math.max(board.zoom, 15) }, 700) }}><Icon name="location" size={19} /></button>}
      {controls.compass && <button ref={compass} className="mw-map-button mw-map-compass mw-glass" style={{ top: 12 + (inset.top ?? 0) + (controls.me ? 54 : 0), right: 12 + (inset.right ?? 0), opacity: 0, transition: 'opacity .25s' }} onClick={() => board.go({ heading: 0 }, 300)}>N</button>}
      <div className="mw-map-legal" style={{ left: 12 + (inset.left ?? 0), bottom: 8 + (inset.bottom ?? 0) }}>Legal</div>
    </div>
  )
})

/** Puts an element where a place is on the map. Gets the element, and the place as something that can be moved by itself until there is another one. */
export function usePlace(coordinate) {
  const board = useContext(Board), ref = useRef(), item = useRef({}), { latitude, longitude } = coordinate ?? {}, key = `${latitude} ${longitude}`
  if (item.current.key !== key) Object.assign(item.current, { key, isMoved: false, world: Number.isFinite(latitude) && Number.isFinite(longitude) ? project({ latitude, longitude }) : undefined })
  useLayoutEffect(() => {
    item.current.place = () => {
      const { world } = item.current, [x, y] = world ? board.point(world) : [-9999, -9999]
      if (ref.current) ref.current.style.transform = `translate(${x}px,${y}px)`
    }
    return board.add(item.current)
  }, [board])
  useLayoutEffect(() => item.current.place(), [board, key])
  return [ref, item.current]
}

/** Draws something on the map that isn't an element, and says whether a point is on it. */
export function useShape(shape) {
  const board = useContext(Board), item = useRef({})
  Object.assign(item.current, shape)
  useLayoutEffect(() => board.add(item.current), [board])
  useEffect(() => board.changed())
}

function Me({ tint }) {
  const board = useContext(Board), [now, setNow] = useState(() => position()), [ref] = usePlace(now)
  useEffect(() => { const timer = setInterval(() => { const next = position(); setNow(next); board.options.onUser?.(next) }, 1000); return () => clearInterval(timer) }, [board])
  return <div ref={ref} className="mw-map-place" style={{ pointerEvents: 'none', '--me': tint }}><div className="mw-map-me" /></div>
}
