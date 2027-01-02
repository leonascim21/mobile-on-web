// The views of Mapbox's and MapLibre's packages, on our map. What each package calls its parts is in maplibre.js and mapbox.js.
import { createContext, forwardRef, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { DeviceEventEmitter, View, useColorScheme } from 'react-native'
import { Board, MapBoard, makeBoard, usePlace } from '../kit/map/board'
import { looks } from '../kit/map/draw'
import { edgesOf, featuresOf, makeLayers, readStyle, zoomIn, zoomOut } from '../kit/map/layers'
import { Pin } from '../kit/map/pins'
import { drawTiles } from '../kit/map/tiles'
import { project, side, unproject } from '../kit/map/world'
import { cssColor, look } from '../kit/style'
import { add, fromBase64, newName, temporary } from '../native/system/disk'
import { distance, position } from '../native/system/place'
import { silent, useCommands } from '../react-native/NativeModules'
import { pixels } from './snapshot'

const Own = createContext(null)
export const useOwn = () => useContext(Own)
/** What a native module is given to say which view it means is the view's element, which knows the rest. */
export const ownOf = element => { const own = element?.mapState; if (!own) throw new Error('There is no map for this view.'); return own }
const ready = own => new Promise(done => { if (own.isReady) done(own); else own.later.push(() => done(own)) })
export const whenReady = element => ready(ownOf(element))

const places = ([longitude, latitude]) => project({ latitude, longitude })
export const pair = ({ latitude, longitude }) => [longitude, latitude]
const turned = (x, y, degrees) => { const angle = degrees * Math.PI / 180, [sine, cosine] = [Math.sin(angle), Math.cos(angle)]; return [x * cosine - y * sine, x * sine + y * cosine] }
const sum = (a = {}, b = {}) => Object.fromEntries(['top', 'right', 'bottom', 'left'].map(name => [name, (a[name] ?? 0) + (b[name] ?? 0)]))
/** How far the middle of what isn't covered is from the middle of the view. */
const shiftOf = ({ left, right, top, bottom }) => [(left - right) / 2, (top - bottom) / 2]

/** Where a camera of theirs is, in ours: `center` and `zoom`, or `bounds` that have to fit, out of the way of the `padding`. */
function seen(own, { center, bounds, zoom, bearing, pitch, padding }, map) {
  if (padding) own.padding = padding
  const room = sum(own.padding, own.inset), { width, height } = map.size, heading = (((bearing ?? map.heading) % 360) + 360) % 360, { minZoom = 0, maxZoom = 23 } = own.limits
  const shift = shiftOf(room), [a, b] = turned(...shift, map.heading), before = side * 2 ** map.zoom
  let [x, y] = center ? places(center) : [map.x + a / before, map.y + b / before], next = zoom === undefined || zoom === null ? map.zoom : zoomIn(zoom)
  if (bounds) {
    const [[left, bottom], [right, top]] = [places(bounds.slice(0, 2)), places(bounds.slice(2))], wide = Math.max(width - room.left - room.right, 20), tall = Math.max(height - room.top - room.bottom, 20)
    x = (left + right) / 2
    y = (top + bottom) / 2
    next = Math.min(Math.log2(wide / side / Math.max(right - left, 1e-9)), Math.log2(tall / side / Math.max(bottom - top, 1e-9)))
  }
  next = Math.min(Math.max(next, zoomIn(minZoom)), zoomIn(maxZoom))
  const [right, down] = turned(...shift, heading), scale = side * 2 ** next
  return { x: x - right / scale, y: y - down / scale, zoom: next, heading, pitch: pitch ?? map.pitch }
}
/** What can be asked of a map. */
const asks = own => ({
  view() {
    const map = own.board, { width, height } = map.size, [x, y] = shiftOf(sum(own.padding, own.inset)), all = [[0, 0], [width, 0], [0, height], [width, height]].map(one => pair(map.coordinate(...one)))
    return { center: pair(map.coordinate(width / 2 + x, height / 2 + y)), zoom: zoomOut(map.zoom), bearing: map.heading, pitch: map.pitch, bounds: edgesOf(all) }
  },
  go(stop, done) { const time = stop.easing === 'none' ? 0 : stop.duration ?? 0; own.board.go(seen(own, stop, own.board), time, { isStraight: stop.easing !== 'fly', done }) },
  picture: async () => { own.board.draw(Infinity); return pixels(own.element) },
})

function makeOwn() {
  const own = makeLayers({ onMissing: name => { for (const tell of own.askers) tell(name) } })
  Object.assign(own, { later: [], limits: {}, padding: undefined, inset: undefined, first: undefined, follow: undefined, askers: new Set(), touched: new Map(), marks: new Set(), ...asks(own) })
  own.select = mark => { for (const one of own.marks) one.set(one === mark) }
  own.unfollow = () => { if (!own.follow) return; const { told } = own.follow; own.follow = undefined; told?.(null) }
  return own
}

/** The picture of a map as a file, or as its data. */
export const asFile = (url, isText) => (isText ? url : add(temporary, fromBase64(url), newName('png')))
/** A picture of a map that isn't on the screen. */
export async function pictureOfMap({ width, height, styleText, ...stop }) {
  const own = makeOwn(), map = makeBoard(), value = parsed(styleText)
  Object.assign(map, { canvas: document.createElement('canvas'), size: { width, height }, zoom: zoomIn(0), options: { colors: looks[groundOf(value?.name ?? String(styleText ?? ''), false)], maxZoom: 24 } })
  own.board = map
  if (value) readStyle(own, value, tilesOf)
  map.add({ draw: own.draw })
  cancelAnimationFrame(map.frame)
  Object.assign(map, seen(own, stop, map))
  map.draw(Infinity)
  cancelAnimationFrame(map.frame)
  return map.canvas.toDataURL('image/png')
}

/** The colours of our ground for a style of theirs, by what its address says. */
const groundOf = (style, isDark) => (/satellite|hybrid|imagery/i.test(style) ? 'satellite' : /dark|night|black/i.test(style) ? 'dark' : /light|positron|gray|grey|toner|mono/i.test(style) ? 'mutedlight' : /standard(?!.*street)/i.test(style) && isDark ? 'dark' : 'light')
const parsed = style => { if (typeof style !== 'string' || !/^\s*\{/.test(style)) return undefined; try { return JSON.parse(style) } catch { return undefined } }

/** `on` has what is told: `start`, `ready`, `press`, `hold`, `will`, `is` and `did`. The rest is as on a phone. */
export const StyledMap = forwardRef(function StyledMap({ styleText, on, canScroll = true, canZoom = true, canRotate = true, canZoomByTap = true, compass, scale, inset, hasUser, tint, style, children, commands, ...props }, ref) {
  const box = useRef(), board = useRef(), kept = useRef(), latest = useRef(on), isDark = useColorScheme() === 'dark'
  const own = kept.current ??= makeOwn(), written = useRef({}), [hasPuck, setPuck] = useState(false)
  if (written.current.text !== styleText) written.current = { text: styleText, value: parsed(styleText) }
  latest.current = on
  Object.assign(own, { inset, setPuck })
  useCommands(ref, box, { mapState: own, ...commands })
  useLayoutEffect(() => {
    Object.assign(own, { board: board.current, element: box.current })
    return board.current.add({ zIndex: 0, draw: own.draw })
  }, [])
  const { value } = written.current, ownGround = value && !Object.values(value.sources ?? {}).some(one => one.type !== 'geojson'), ground = groundOf(value ? `${value.name ?? ''} ${Object.values(value.sources ?? {}).map(one => one.url ?? one.tiles?.[0] ?? '').join(' ')}` : String(styleText ?? ''), isDark)
  useLayoutEffect(() => (value ? readStyle(own, value, tilesOf) : undefined), [value])
  const at = (x, y) => ({ lngLat: pair(own.board.coordinate(x, y)), point: [x, y] })
  const options = {
    colors: looks[ground], isBare: ownGround, canScroll, canZoom, canRotate, canZoomByTap, minZoom: zoomIn(own.limits.minZoom ?? 0), maxZoom: zoomIn(own.limits.maxZoom ?? 23),
    limit(map) {
      const { bounds } = own.limits
      if (!bounds) return
      // The view stays within them, or in their middle if it is larger.
      const [[left, bottom], [right, top]] = [places(bounds.slice(0, 2)), places(bounds.slice(2))], scale = side * 2 ** map.zoom, [wide, tall] = [map.size.width / 2 / scale, map.size.height / 2 / scale], keep = (value, low, high) => (low > high ? (low + high) / 2 : Math.min(Math.max(value, low), high))
      map.x = keep(map.x, left + wide, right - wide)
      map.y = keep(map.y, top + tall, bottom - tall)
    },
    onTap(x, y) {
      own.select()
      const where = at(x, y), sides = [...own.touched.values()].map(one => one.room), room = name => Math.max(...sides.map(one => one[name]), 0)
      const found = own.touched.size ? own.inside([x - room('left'), y - room('top'), x + room('right'), y + room('bottom')], { isTap: true }).filter(one => own.touched.has(one.layer.source)) : []
      const first = found[0]?.layer.source
      latest.current.press?.(where, first && { press: own.touched.get(first).press, features: found.filter(one => one.layer.source === first).map(one => one.feature) })
    },
    onHold: (x, y) => latest.current.hold?.(at(x, y)),
    onMoveStart: isGesture => { if (isGesture) own.unfollow(); own.isGesture = !!isGesture; latest.current.will?.(own.view(), !!isGesture) },
    onMove: isGesture => latest.current.is?.(own.view(), !!isGesture),
    onMoveEnd: isGesture => { own.isGesture = false; latest.current.did?.(own.view(), !!isGesture) },
  }
  return (
    <View {...props} ref={box} style={[{ overflow: 'clip' }, style]}>
      <Own.Provider value={own}>
        <MapBoard
          ref={board} options={options} className={look(ground === 'dark' || ground === 'satellite' ? 'dark' : 'light')} hasUser={hasUser || hasPuck} tint={tint === undefined ? undefined : cssColor(tint)} controls={{ compass, scale, inset }}
          start={size => seen(own, own.first ?? {}, { size, x: 0.5, y: 0.5, zoom: zoomIn(0), heading: 0, pitch: 0 })}
          onReady={() => { latest.current.start?.(); setTimeout(() => { if (!own.board) return; own.isReady = true; latest.current.ready?.(); latest.current.did?.(own.view(), false); for (const run of own.later.splice(0)) run() }, 30) }}
        >
          {children}
        </MapBoard>
      </Own.Provider>
    </View>
  )
})

/** Something of a map that isn't seen itself. Its element is for native modules to find it by. */
const Hidden = ({ box, children }) => <><div ref={box} style={{ display: 'none' }} />{children}</>

/** The camera. `first` is where it starts, `stop` where it is asked to be, and `follow` whether it goes with the phone. */
export const Camera = forwardRef(function Camera({ first, stop, limits, follow, onFollow, commands }, ref) {
  const own = useOwn(), box = useRef(), text = JSON.stringify(stop ?? null), before = useRef(text), tell = useRef(onFollow)
  tell.current = onFollow
  useCommands(ref, box, { mapState: own, ...commands })
  useLayoutEffect(() => {
    Object.assign(own.limits, { minZoom: undefined, maxZoom: undefined, bounds: undefined }, limits)
    if (own.board) Object.assign(own.board.options, { minZoom: zoomIn(limits?.minZoom ?? 0), maxZoom: zoomIn(limits?.maxZoom ?? 23) })
    if (own.isReady) own.board.moved()
  }, [JSON.stringify(limits ?? null)])
  useLayoutEffect(() => { if (!own.isReady && (first || stop)) own.first = { ...first, ...Object.fromEntries(Object.entries(stop ?? {}).filter(one => one[1] !== undefined)) } }, [])
  useEffect(() => { if (text === before.current) return; before.current = text; if (stop && !follow) ready(own).then(() => own.go(stop)) }, [text])
  const way = follow && JSON.stringify(follow)
  useEffect(() => {
    if (!follow) { own.follow = undefined; return }
    const mine = own.follow = { ...follow, told: mode => tell.current?.(mode) }, { mode, zoom, pitch, bearing, padding } = follow
    let isFirst = true
    const go = () => {
      if (own.follow !== mine) return
      const { heading, ...place } = position()
      own.go({ center: pair(place), zoom: isFirst ? zoom ?? Math.max(zoomOut(own.board.zoom), 14) : undefined, pitch, padding, bearing: mode === 'heading' || mode === 'course' ? heading : isFirst ? bearing : undefined, duration: isFirst ? 400 : 900, easing: 'linear' })
      isFirst = false
    }
    let timer
    ready(own).then(() => { if (own.follow !== mine) return; tell.current?.(mode); go(); timer = setInterval(go, 1000) })
    return () => { clearInterval(timer); if (own.follow === mine) own.follow = undefined }
  }, [way])
  return <Hidden box={box} />
})

const roomOf = (box = {}) => (box.width !== undefined ? { left: box.width / 2, right: box.width / 2, top: box.height / 2, bottom: box.height / 2 } : { left: box.left ?? 22, right: box.right ?? 22, top: box.top ?? 22, bottom: box.bottom ?? 22 })
/** Places in GeoJSON. `data` is that as text, or an address where it is. */
export const Shapes = forwardRef(function Shapes({ id, data, cluster, hitbox, onPress, commands, children }, ref) {
  const own = useOwn(), box = useRef(), press = useRef(onPress), isTouched = !!onPress
  press.current = onPress
  useCommands(ref, box, { mapState: own, sourceId: id, ...commands })
  useLayoutEffect(() => {
    let isOld = false, remove = () => {}
    const put = value => { if (!isOld) remove = own.source(id, { features: featuresOf(value), cluster }) }
    if (typeof data === 'string' && !/^\s*[{[]/.test(data)) {
      put(undefined)
      fetch(data).then(answer => { if (!answer.ok) throw new Error(`The server answered ${answer.status}`); return answer.json() }).then(put).catch(error => console.warn(`The map’s places from ${data} didn’t load. ${error.message}`))
    } else try { put(typeof data === 'string' ? JSON.parse(data) : data) } catch { console.error('The map was given places that aren’t GeoJSON.') }
    return () => { isOld = true; remove() }
  }, [id, data, JSON.stringify(cluster ?? null)])
  useLayoutEffect(() => { if (!isTouched) return undefined; own.touched.set(id, { room: roomOf(hitbox), press: event => press.current(event) }); return () => own.touched.delete(id) }, [id, isTouched, JSON.stringify(hitbox ?? null)])
  return <Hidden box={box}>{children}</Hidden>
})
function tilesOf({ tiles, tileSize = 512, minzoom = 0, maxzoom = 22, scheme }) {
  const [server] = tiles
  // Squares that are twice as large are for a zoom less.
  return (ctx, map) => drawTiles(ctx, map, { server, least: minzoom, most: 23, last: maxzoom, size: tileSize, isFlipped: scheme === 'tms', addressOf: (x, y, z) => server.replace(/\{([xyz])\}/g, (_, name) => ({ x, y, z })[name]).replace('{ratio}', '').replace('{quadkey}', () => Array.from({ length: z }, (_, at) => (x >> z - 1 - at & 1) + 2 * (y >> z - 1 - at & 1)).join('')) })
}
/** Squares of pictures from a server. Nothing is drawn of one that isn't there. */
export const Tiles = forwardRef(function Tiles({ id, children, ...source }, ref) {
  const own = useOwn(), box = useRef(), key = JSON.stringify(source)
  useCommands(ref, box, { mapState: own, sourceId: id })
  useLayoutEffect(() => (source.tiles?.length ? own.source(id, { tiles: tilesOf(source) }) : undefined), [id, key])
  return <Hidden box={box}>{children}</Hidden>
})
/** A picture over a part of the map. Its corners go round from the top left. */
export const PictureOver = forwardRef(function PictureOver({ id, url, corners, children }, ref) {
  const own = useOwn(), box = useRef(), key = JSON.stringify(corners ?? null)
  useCommands(ref, box, { mapState: own, sourceId: id })
  useLayoutEffect(() => { if (!url) return undefined; const picture = Object.assign(new window.Image(), { onload: own.changed, src: url }); return own.source(id, { picture, corners }) }, [id, url, key])
  return <Hidden box={box}>{children}</Hidden>
})
/** What only a server has: its places aren't there, and nothing of it is drawn. */
export const Nothing = forwardRef(function Nothing({ id, children }, ref) {
  const own = useOwn(), box = useRef()
  useCommands(ref, box, { mapState: own, sourceId: id })
  return <Hidden box={box}>{children}</Hidden>
})
/** How places look. */
export const Layer = forwardRef(function Layer(layer, ref) {
  const own = useOwn(), box = useRef(), key = JSON.stringify(layer)
  useCommands(ref, box, { mapState: own })
  useLayoutEffect(() => own.layer(layer), [key])
  useLayoutEffect(() => () => own.removeLayer(layer.id), [layer.id])
  return <Hidden box={box} />
})
export const Pictures = forwardRef(function Pictures({ images = {}, onMissing, children }, ref) {
  const own = useOwn(), box = useRef(), tell = useRef(onMissing)
  tell.current = onMissing
  useCommands(ref, box, { mapState: own })
  useLayoutEffect(() => { for (const [name, one] of Object.entries(images)) own.addImage(name, one) }, [JSON.stringify(images)])
  useEffect(() => { const ask = name => tell.current?.(name); own.askers.add(ask); return () => own.askers.delete(ask) }, [])
  return <Hidden box={box}>{children}</Hidden>
})
export const Puck = forwardRef(function Puck({ isShown = true }, ref) {
  const own = useOwn(), box = useRef()
  useCommands(ref, box, {})
  useEffect(() => { own.setPuck(isShown); return () => own.setPuck(false) }, [isShown])
  return <Hidden box={box} />
})

const Mark = createContext(null)
/** A view at a place. With `isPin` it can be selected and dragged, and is a pin if there is nothing in it. */
export const Marker = forwardRef(function Marker({ lngLat, anchor, offset, isPin, selected, draggable, zIndex = 0, title, isHidden, on = {}, style, children, commands, minZoom, maxZoom, ...props }, ref) {
  const own = useOwn(), board = useContext(Board), coordinate = { latitude: lngLat?.[1], longitude: lngLat?.[0] }, [place, item] = usePlace(coordinate), box = useRef(), [isOn, setOn] = useState(false), [isEmpty, setEmpty] = useState(false), [isHeld, setHeld] = useState(false), latest = useRef(on)
  latest.current = on
  useCommands(ref, box, commands ?? {})
  useLayoutEffect(() => { if (isPin) setEmpty(!box.current.firstElementChild?.offsetWidth) })
  const now = () => { const [x, y] = board.point(item.world); return { lngLat: item.isMoved ? pair(unproject(...item.world)) : lngLat, point: [x, y] } }, mark = useRef({}).current, wasOn = useRef(false)
  mark.set = next => {
    if (next === wasOn.current || !isPin) return
    wasOn.current = next
    setOn(next)
    latest.current[next ? 'select' : 'deselect']?.(now())
  }
  useEffect(() => { own.marks.add(mark); return () => own.marks.delete(mark) }, [])
  useEffect(() => { if (selected !== undefined) { if (selected) own.select(mark); else mark.set(false) } }, [selected])
  // Some are only there from one zoom to another.
  useEffect(() => (minZoom === undefined && maxZoom === undefined ? undefined : board.add({ place: map => { const zoom = zoomOut(map.zoom); box.current.style.visibility = zoom >= (minZoom ?? 0) && zoom <= (maxZoom ?? 24) ? '' : 'hidden' } })), [minZoom, maxZoom])
  const click = () => { if (board.wasFar) return; latest.current.press?.(now()); if (isPin) own.select(mark) }
  const hold = event => {
    if (!draggable || event.button) return
    const { clientX: x, clientY: y, pointerId } = event, [startX, startY] = board.point(item.world)
    let isTaken = false
    const timer = setTimeout(() => { isTaken = board.isTaken = board.wasFar = true; setHeld(true); latest.current.dragStart?.(now()) }, 350)
    const move = next => {
      if (next.pointerId !== pointerId) return
      if (!isTaken) { if (Math.hypot(next.clientX - x, next.clientY - y) > 6) end(next); return }
      item.world = board.world(startX + next.clientX - x, startY + next.clientY - y)
      item.isMoved = true
      item.place()
      latest.current.drag?.(now())
    }
    const end = next => {
      if (next.pointerId !== pointerId) return
      clearTimeout(timer)
      for (const [name, listener] of all) window.removeEventListener(name, listener)
      if (!isTaken) return
      board.isTaken = false
      setHeld(false)
      latest.current.dragEnd?.(now())
    }
    const all = [['pointermove', move], ['pointerup', end], ['pointercancel', end]]
    for (const [name, listener] of all) window.addEventListener(name, listener)
  }
  const { x = 0.5, y = 0.5 } = anchor ?? {}
  return (
    // Those further south are in front.
    <div ref={place} className="mw-map-place" style={{ zIndex: (isOn ? 1e8 : 0) + Math.round(zIndex) * 20000 + Math.round((90 - (coordinate.latitude ?? 0)) * 100), ...isHidden && { display: 'none' } }}>
      <div ref={box} data-testid={props.testID} aria-label={title} onClick={click} onPointerDown={hold} style={{ position: 'absolute', width: 'max-content', transform: isEmpty ? undefined : `translate(${-x * 100}%,${-y * 100}%) translate(${offset?.x ?? 0}px,${offset?.y ?? 0}px)${isHeld ? ' translateY(-10px)' : ''}`, transition: 'transform .2s' }}>
        <Mark.Provider value={isOn}><View style={[style, { position: 'relative' }]}>{children}</View></Mark.Provider>
        {isPin && isEmpty && <div style={{ position: 'absolute', left: -14, top: -33, width: 28, height: 33 }}><Pin isOn={isOn} /></div>}
      </div>
    </div>
  )
})
/** The bubble over a mark that is selected. What it looks like, its package says. */
export const Callout = forwardRef(function Callout({ style, children }, ref) {
  const isOn = useContext(Mark), box = useRef()
  useCommands(ref, box, {})
  return <div ref={box} style={{ position: 'absolute', left: '50%', bottom: '100%', width: 'max-content', transform: 'translateX(-50%)', zIndex: 2, display: isOn ? 'block' : 'none' }} onClick={event => event.stopPropagation()}><View style={[style, { position: 'relative', left: 0, top: 0 }]}>{isOn ? children : null}</View></div>
})

/** Where the phone is, told about once a second. `tell` gets what a phone's location has. */
export function follower(tell) {
  let timer, last, far = 0
  const now = () => ({ coords: { ...position(), accuracy: 5, altitudeAccuracy: 3 }, timestamp: Date.now() })
  const look = () => { const next = now(); if (last && distance(last.coords, next.coords) < far) return; last = next; tell(next) }
  return {
    now, start(least) { if (Number.isFinite(least)) far = Math.max(least, 0); clearInterval(timer); last = undefined; timer = setInterval(look, 1000); setTimeout(() => { if (timer) look() }, 60) },
    stop() { clearInterval(timer); timer = undefined }, setMinDisplacement(least) { far = Math.max(least, 0) },
  }
}
export const emit = (name, value) => DeviceEventEmitter.emit(name, value)
/** Keeping a part of a map for later. Its squares come from a server that a demo doesn't ask, so there is nothing to keep. */
export const offline = known => silent({ createPack: async () => { throw new Error('Maps can’t be kept for later in a demo.') }, getPacks: async () => [], getPackStatus: async () => { throw new Error('There is no such pack.') }, setPackObserver: async () => false, ...known })
/** A copy of places as they come back over the bridge. */
export const copied = features => features.map(({ type, id, geometry, properties }) => structuredClone({ type, ...id !== undefined && { id }, geometry, properties: properties ?? {} }))
