// Maps without a server: a world that is made up, with the real coasts and countries, in the look of Apple's.
import { Children, createContext, forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Animated as RNAnimated, Image, View, useColorScheme } from 'react-native'
import { Board, MapBoard, cameraFor, metresAt, usePlace } from '../kit/map/board'
import { looks } from '../kit/map/draw'
import { Bubble, Pin } from '../kit/map/pins'
import { Circle, Polygon, Polyline, color, eventOf, shapeOf } from '../kit/map/shapes'
import { project, side, unproject } from '../kit/map/world'
import { cssColor, look } from '../kit/style'
import { addressAt } from '../native/system/place'
import { pixels } from './snapshot'

export const PROVIDER_DEFAULT = undefined, PROVIDER_GOOGLE = 'google'
export const MAP_TYPES = { STANDARD: 'standard', SATELLITE: 'satellite', HYBRID: 'hybrid', TERRAIN: 'terrain', NONE: 'none', MUTEDSTANDARD: 'mutedStandard', SATELLITE_FLYOVER: 'satelliteFlyover', HYBRID_FLYOVER: 'hybridFlyover' }

/** What a map shares with what is on it: its events, and which mark is selected. */
const Shared = createContext(null)
const sourceOf = image => Image.resolveAssetSource?.(image) ?? (typeof image === 'string' ? { uri: image } : image)
const isSame = (a, b) => a && b && ['latitude', 'longitude', 'latitudeDelta', 'longitudeDelta'].every(name => Math.abs(a[name] - b[name]) < 1e-7)
// The camera of MapKit sees 30 degrees from top to bottom.
const heightOf = ({ size, x, y, zoom }) => size.height * metresAt(unproject(x, y).latitude, zoom) / 2 / Math.tan(Math.PI / 12)

/** The colours of a style made for Google's maps, as far as there are such things here. */
function styled(colors, style) {
  if (!Array.isArray(style) || !style.length) return colors
  const own = {}, set = (names, color) => { for (const name of names) own[name] = color }
  for (const { featureType = 'all', elementType = 'all', stylers = [] } of style) {
    const color = stylers.find(one => one?.color)?.color, isText = elementType.startsWith('labels')
    if (!/^#[0-9a-f]{6}$/i.test(color ?? '')) continue
    if (isText) { if (featureType === 'all') set(/stroke/.test(elementType) ? ['halo'] : ['text', 'strong', 'parkText', 'waterText'], color); continue }
    if (/stroke$/.test(elementType)) { if (/^road/.test(featureType)) set(featureType === 'road.highway' ? ['motorwayEdge'] : ['edge', 'mainEdge', 'motorwayEdge'], color); continue }
    if (featureType === 'all') set(['land', 'far', 'grass', 'building', 'park', 'street', 'main', 'motorway', 'edge', 'mainEdge', 'motorwayEdge', 'water'], color)
    else if (/^landscape/.test(featureType)) set(['land', 'far', 'grass', 'building'], color)
    else if (/^water/.test(featureType)) set(['water'], color)
    else if (/^poi\.park/.test(featureType) || featureType === 'poi') set(['park'], color)
    else if (featureType === 'road') set(['street', 'main', 'motorway'], color)
    else set({ 'road.highway': ['motorway'], 'road.arterial': ['main'], 'road.local': ['street'] }[featureType] ?? [], color)
  }
  return { ...colors, ...own }
}
const styles = new Map()
function colorsOf(type, isDark, style) {
  const base = looks[/satellite|hybrid/.test(type) ? 'satellite' : `${type === 'mutedStandard' ? 'muted' : ''}${isDark ? 'dark' : 'light'}`], key = `${type}${isDark}${JSON.stringify(style ?? 0)}`
  if (!styles.has(key)) styles.set(key, styled(base, style))
  return styles.get(key)
}

const MapView = forwardRef(function MapView(props, ref) {
  const own = useColorScheme(), board = useRef(), box = useRef(), latest = useRef(props), [selected, select] = useState(), marks = useRef(new Map()), told = useRef()
  latest.current = props
  const { region, initialRegion, camera, initialCamera, provider, mapType = 'standard', userInterfaceStyle, customMapStyle, showsUserLocation, tintColor, showsCompass = true, showsScale, showsMyLocationButton, mapPadding, compassOffset, children, style, onLayout, pointerEvents, testID, nativeID, id, accessible, accessibilityLabel } = props
  const call = (name, ...rest) => latest.current[name]?.(...rest), place = (x, y) => ({ coordinate: board.current.coordinate(x, y), position: { x, y } })
  const isDark = (userInterfaceStyle ?? own) === 'dark'
  const moved = (name, isGesture) => { const now = board.current.region(); told.current = now; call(name, now, { isGesture: !!isGesture }) }
  const shared = useRef({ marks: marks.current, call, select }).current
  Object.assign(shared, { selected, isGoogle: provider === 'google' })

  /** Where a camera of theirs is, in ours. */
  const seen = ({ center, heading, pitch, altitude, zoom } = {}, now) => {
    const [x, y] = center ? project(center) : [now.x, now.y]
    return { x, y, heading: heading ?? now.heading, pitch: pitch ?? now.pitch, zoom: altitude ? Math.min(Math.log2(heightOf({ ...now, x, y, zoom: 0 }) / altitude), 20) : zoom ?? (now.isDrawn ? now.zoom : 15) }
  }
  const go = (where, time) => board.current.go({ heading: board.current.heading, ...where }, time)
  const fit = (coordinates, { edgePadding, animated = true } = {}) => {
    const map = board.current, all = (coordinates ?? []).filter(one => one && Number.isFinite(one.latitude)).map(project), { top = 0, left = 0, bottom = 0, right = 0 } = edgePadding ?? {}
    if (!all.length || !map.size.width) return
    const xs = all.map(one => one[0]), ys = all.map(one => one[1]), from = [Math.min(...xs), Math.min(...ys)], to = [Math.max(...xs), Math.max(...ys)], wide = Math.max(map.size.width - left - right, 20), tall = Math.max(map.size.height - top - bottom, 20)
    const zoom = Math.min(Math.log2(wide / side / Math.max(to[0] - from[0], 1e-7)), Math.log2(tall / side / Math.max(to[1] - from[1], 1e-7)), 18), scale = side * 2 ** zoom
    go({ x: (from[0] + to[0]) / 2 + (right - left) / 2 / scale, y: (from[1] + to[1]) / 2 + (bottom - top) / 2 / scale, zoom, heading: 0 }, animated ? 500 : 0)
  }
  const handle = {
    getCamera: async () => { const map = board.current, { heading, pitch, zoom } = map; return { center: unproject(map.x, map.y), heading, pitch, ...(provider === 'google' ? { zoom } : { altitude: heightOf(map) }) } },
    setCamera: next => board.current.go(seen(next, board.current)),
    animateCamera: (next, { duration = 500 } = {}) => board.current.go(seen(next, board.current), duration),
    setRegion: next => go(cameraFor(next, board.current.size)),
    animateToRegion: (next, duration = 500) => go(cameraFor(next, board.current.size), duration),
    animateToCoordinate: (center, duration = 500) => board.current.go(seen({ center }, board.current), duration),
    animateToNavigation: (center, heading, pitch, duration = 500) => board.current.go(seen({ center, heading, pitch }, board.current), duration),
    animateToBearing: (heading, duration = 500) => board.current.go({ heading }, duration),
    animateToViewingAngle: (pitch, duration = 500) => board.current.go({ pitch }, duration),
    fitToElements: options => fit([...marks.current.values()].map(one => one.coordinate()), typeof options === 'object' ? options : { animated: options }),
    fitToSuppliedMarkers: (names, options) => fit([...marks.current.values()].filter(one => names.includes(one.identifier())).map(one => one.coordinate()), typeof options === 'object' ? options : { animated: options }),
    fitToCoordinates: fit,
    getMapBoundaries: async () => {
      const { width, height } = board.current.size, all = [[0, 0], [width, 0], [0, height], [width, height]].map(one => board.current.world(...one)), xs = all.map(one => one[0]), ys = all.map(one => one[1])
      return { northEast: unproject(Math.max(...xs), Math.min(...ys)), southWest: unproject(Math.min(...xs), Math.max(...ys)) }
    },
    setMapBoundaries(northEast, southWest) {
      const [right, top] = project(northEast), [left, bottom] = project(southWest)
      board.current.bounds = { left, top, right, bottom }
      board.current.moved()
    },
    setIndoorActiveLevelIndex() {},
    async takeSnapshot(options = {}) {
      const { width, height, region, format = 'png', quality = 1, result = 'file' } = options, map = board.current, before = { x: map.x, y: map.y, zoom: map.zoom, heading: map.heading }
      if (region) Object.assign(map, cameraFor(region, map.size), { heading: 0 })
      map.draw(Infinity)
      const url = await pixels(box.current, { width, height, format, quality })
      if (region) { Object.assign(map, before); map.changed() }
      return result === 'base64' ? url.slice(url.indexOf(',') + 1) : url
    },
    addressForCoordinate: async coordinate => { const { formattedAddress: _, city, region, country, isoCountryCode, postalCode, street, streetNumber, name } = addressAt(coordinate); return { name, thoroughfare: street, subThoroughfare: streetNumber, subLocality: null, locality: city, subAdministrativeArea: city, administrativeArea: region, postalCode, country, countryCode: isoCountryCode } },
    pointForCoordinate: async coordinate => { const [x, y] = board.current.at(coordinate); return { x, y } },
    coordinateForPoint: async ({ x, y }) => board.current.coordinate(x, y),
    getMarkersFrames: async (isVisible = false) => {
      const { width, height } = board.current.size, all = [...marks.current.values()].map(one => [one.identifier() ?? 'unknown', one.frame()])
      return Object.fromEntries(all.filter(([, { point }]) => !isVisible || (point.x > 0 && point.y > 0 && point.x < width && point.y < height)))
    },
    boundingBoxForRegion: ({ latitude, longitude, latitudeDelta, longitudeDelta }) => ({ northEast: { latitude: latitude + latitudeDelta / 2, longitude: longitude + longitudeDelta / 2 }, southWest: { latitude: latitude - latitudeDelta / 2, longitude: longitude - longitudeDelta / 2 } }),
    setNativeProps({ region: next }) { if (next && !isSame(next, told.current)) handle.setRegion(next) },
    measure: (...rest) => box.current.measure(...rest), measureInWindow: (...rest) => box.current.measureInWindow(...rest),
  }
  useImperativeHandle(ref, () => handle, [])

  const isFirst = useRef(true)
  useEffect(() => {
    if (isFirst.current) { isFirst.current = false; return }
    if (region && !isSame(region, told.current)) handle.setRegion(region)
  }, [region?.latitude, region?.longitude, region?.latitudeDelta, region?.longitudeDelta])
  const from = camera && JSON.stringify(camera), before = useRef(from)
  useEffect(() => { if (from && from !== before.current) { before.current = from; handle.setCamera(camera) } }, [from])

  const zoomFor = delta => Math.log2((board.current?.size.width || 390) / side / (delta / 360))
  const options = {
    colors: colorsOf(mapType, isDark, provider === 'google' ? customMapStyle : undefined), isBare: mapType === 'none', hasNames: !/^satellite/.test(mapType), hasShops: props.showsPointsOfInterest !== false && props.showsPointsOfInterests !== false && !props.pointsOfInterestFilter?.length,
    canScroll: props.scrollEnabled !== false, canZoom: props.zoomEnabled !== false, canZoomByTap: props.zoomTapEnabled, canRotate: props.rotateEnabled !== false,
    minZoom: Math.max(props.minZoomLevel ?? 0, props.maxDelta ? zoomFor(props.maxDelta) : 0), maxZoom: Math.min(props.maxZoomLevel || 20, props.minDelta ? zoomFor(props.minDelta) : 20),
    limit(map) { const { bounds } = map; if (bounds) { map.x = Math.min(Math.max(map.x, bounds.left), bounds.right); map.y = Math.min(Math.max(map.y, bounds.top), bounds.bottom) } },
    onTap(x, y) {
      for (const item of [...board.current.items].filter(one => one.hit).sort((a, b) => (b.zIndex ?? 0) - (a.zIndex ?? 0))) if (item.hit(x, y, board.current)) { item.tap(eventOf({ ...place(x, y), id: item.id, action: item.action })); break }
      select(undefined)
      call('onPress', eventOf(place(x, y)))
    },
    onHold: (x, y) => call('onLongPress', eventOf(place(x, y))), onDoubleTap: (x, y) => call('onDoublePress', eventOf(place(x, y))), onDrag: (x, y) => call('onPanDrag', eventOf(place(x, y))),
    onMoveStart: isGesture => moved('onRegionChangeStart', isGesture), onMove: isGesture => moved('onRegionChange', isGesture), onMoveEnd: isGesture => moved('onRegionChangeComplete', isGesture),
    onUser(now) {
      const { altitude, heading, speed, latitude, longitude } = now
      call('onUserLocationChange', eventOf({ coordinate: { latitude, longitude, altitude, heading, speed, accuracy: 5, altitudeAccuracy: 3, timestamp: Date.now(), isFromMockProvider: false } }))
      if (latest.current.followsUserLocation && !board.current.isMoving) board.current.go(seen({ center: now }, board.current), 300)
    },
  }
  const { top = 0, left = 0, right = 0, bottom = 0 } = mapPadding ?? {}
  return (
    <View {...{ onLayout, pointerEvents, testID, nativeID, id, accessible, accessibilityLabel }} ref={box} style={[{ overflow: 'hidden' }, style]}>
      <Shared.Provider value={{ ...shared }}>
        <MapBoard
          ref={board} options={options} className={look(isDark ? 'dark' : 'light')} hasUser={showsUserLocation} tint={props.userLocationAnnotationTitle === undefined && tintColor ? cssColor(tintColor) : undefined}
          controls={{ compass: showsCompass, scale: showsScale, me: provider === 'google' && showsUserLocation && showsMyLocationButton !== false, inset: { top: top + (compassOffset?.y ?? 0), left, right: right - (compassOffset?.x ?? 0), bottom } }}
          start={size => { const map = { size, x: 0.5, y: 0.4, zoom: 2, heading: 0, pitch: 0 }, where = region ?? initialRegion, eye = camera ?? initialCamera; return where ? cameraFor(where, size) : eye ? seen(eye, map) : {} }}
          onReady={() => { const now = board.current.region(); told.current = now; setTimeout(() => { if (!board.current) return; call('onMapReady', eventOf({})); call('onRegionChangeComplete', now, { isGesture: false }); call('onMapLoaded', eventOf({})) }, 30) }}
        >
          {children}
        </MapBoard>
      </Shared.Provider>
    </View>
  )
})

/** What a mark tells its bubble. */
const Mark = createContext(null)

const Marker = forwardRef(function Marker(props, ref) {
  const { coordinate, title, description, pinColor, image, icon, children, draggable, opacity = 1, zIndex = 0, centerOffset, calloutOffset, anchor, rotation, isPreselected, style, tappable = true, testID, accessibilityLabel } = props
  const shared = useContext(Shared), board = useContext(Board), [place, item] = usePlace(coordinate), box = useRef(), latest = useRef(props), callout = useRef(), key = useRef({}).current, [now, setNow] = useState({})
  latest.current = props
  const isOn = shared.selected === key, parts = Children.toArray(children), hasCallout = parts.some(one => one?.type === Callout), hasOwn = parts.some(one => one?.type !== Callout), source = image ?? icon, picture = source && sourceOf(source)
  const where = () => { const { latitude, longitude } = latest.current.coordinate ?? {}; return item.isMoved ? unproject(...item.world) : { latitude, longitude } }, eventAt = (action, x, y) => eventOf({ action, id: latest.current.identifier ?? 'unknown', coordinate: where(), position: { x, y } })
  const tell = (own, all, event) => { latest.current[own]?.(event); shared.call(all, event) }
  const frame = () => { const element = box.current, outer = element.closest('.mw-map').getBoundingClientRect(), one = element.getBoundingClientRect(), [x, y] = board.at(where()); return { point: { x, y }, frame: { x: one.left - outer.left, y: one.top - outer.top, width: one.width, height: one.height } } }
  const go = (next, time = 500) => { const from = item.world, to = project(next); return animateTo(time, part => { item.world = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]; item.isMoved = true; item.place() }) }
  const set = next => { item.world = project(next); item.isMoved = true; item.place() }
  useImperativeHandle(ref, () => ({
    showCallout: () => shared.select(key), hideCallout: () => shared.select(one => (one === key ? undefined : one)), redrawCallout() {}, redraw() {},
    setCoordinates: set, animateMarkerToCoordinate: go,
    setNativeProps({ coordinate: next, opacity: alpha }) { if (next) set(next); if (alpha !== undefined) box.current.style.opacity = alpha },
    measure: (...rest) => box.current.measure?.(...rest),
  }), [])
  useEffect(() => { shared.marks.set(key, { identifier: () => latest.current.identifier, coordinate: where, frame }); if (isPreselected) shared.select(key); return () => { shared.marks.delete(key); shared.select(one => (one === key ? undefined : one)) } }, [])
  // Selected first and then not any more, as on a phone.
  const wasOn = useRef(false)
  useEffect(() => {
    if (wasOn.current === isOn || !item.world) return
    wasOn.current = isOn
    tell(isOn ? 'onSelect' : 'onDeselect', isOn ? 'onMarkerSelect' : 'onMarkerDeselect', eventAt(isOn ? 'marker-select' : 'marker-deselect', ...board.point(item.world)))
  }, [isOn])
  const click = event => {
    if (board.wasFar || !tappable || callout.current?.contains(event.target)) return
    tell('onPress', 'onMarkerPress', eventAt('marker-press', ...board.point(item.world)))
    shared.select(key)
  }
  const hold = event => {
    if (!draggable || event.button) return
    const { clientX: x, clientY: y, pointerId } = event, [startX, startY] = board.point(item.world)
    let isHeld = false
    const timer = setTimeout(() => { isHeld = board.isTaken = board.wasFar = true; setNow({ isHeld }); tell('onDragStart', 'onMarkerDragStart', eventAt('marker-drag-start', startX, startY)) }, 350)
    const move = next => {
      if (next.pointerId !== pointerId) return
      if (!isHeld) { if (Math.hypot(next.clientX - x, next.clientY - y) > 6) end(); return }
      const place = [startX + next.clientX - x, startY + next.clientY - y]
      item.world = board.world(...place)
      item.isMoved = true
      item.place()
      tell('onDrag', 'onMarkerDrag', eventAt('marker-drag', ...place))
    }
    const end = next => {
      if (next && next.pointerId !== pointerId) return
      clearTimeout(timer)
      for (const [name, listener] of all) window.removeEventListener(name, listener)
      if (!isHeld) return
      board.isTaken = false
      setNow({})
      tell('onDragEnd', 'onMarkerDragEnd', eventAt('marker-drag-end', ...board.point(item.world)))
    }
    const all = [['pointermove', move], ['pointerup', end], ['pointercancel', end]]
    for (const [name, listener] of all) window.addEventListener(name, listener)
  }
  const isPin = !hasOwn && !picture, spot = shared.isGoogle ? [anchor?.x ?? 0.5, anchor?.y ?? 1] : [0.5, 0.5], latitude = coordinate?.latitude ?? 0
  const transform = isPin ? undefined : `translate(${-spot[0] * 100}%,${-spot[1] * 100}%) translate(${centerOffset?.x ?? 0}px,${centerOffset?.y ?? 0}px)${shared.isGoogle && rotation ? ` rotate(${rotation}deg)` : ''}`
  const press = event => { const all = eventAt('callout-press', event.nativeEvent?.offsetX, event.nativeEvent?.offsetY); latest.current.onCalloutPress?.(all); shared.call('onCalloutPress', all); return all }
  return (
    // Those further south are in front.
    <div ref={place} className="mw-map-place" style={{ zIndex: (isOn ? 1e8 : 0) + Math.round(zIndex) * 20000 + Math.round((90 - latitude) * 100) }}>
      <div ref={box} data-testid={testID} aria-label={accessibilityLabel ?? title} role="button" onClickCapture={click} onPointerDown={hold} style={{ position: 'absolute', opacity, transform: `${transform ?? ''}${now.isHeld ? ' translateY(-12px)' : ''}`, transition: 'transform .2s', width: isPin ? 28 : 'max-content', ...(isPin && { height: 33, left: -14, bottom: 0 }) }}>
        {isPin ? <Pin color={pinColor ? cssColor(pinColor) : undefined} isOn={isOn && !title && !description && !hasCallout} /> : <View style={style}>{picture ? <img src={picture.uri} alt="" draggable={false} style={{ display: 'block', ...(picture.width && { width: picture.width, height: picture.height }) }} /> : null}{hasOwn ? <Mark.Provider value={null}>{Children.map(children, one => (one?.type === Callout ? null : one))}</Mark.Provider> : null}</View>}
        <div ref={callout}>
          <Mark.Provider value={{ isOn, board, offset: calloutOffset, press }}>{Children.map(children, one => (one?.type === Callout ? one : null))}</Mark.Provider>
          {isOn && (title || description) && !hasCallout ? <Bubble board={board} title={title} subtitle={description} offset={calloutOffset} onClick={press} /> : null}
        </div>
      </div>
    </div>
  )
})
function animateTo(time, step) {
  const start = performance.now()
  let frame = requestAnimationFrame(function next(now) { const part = Math.min(Math.max((now - start) / time, 0), 1); step(part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2); if (part < 1) frame = requestAnimationFrame(next) })
  return { start() {}, stop: () => cancelAnimationFrame(frame) }
}

const Callout = forwardRef(function Callout({ tooltip, onPress, style, children }, ref) {
  const mark = useContext(Mark)
  useImperativeHandle(ref, () => ({ setNativeProps() {} }))
  if (!mark?.isOn) return null
  return <Bubble board={mark.board} isBare={tooltip} offset={mark.offset} onClick={event => { const all = mark.press(event); onPress?.(all) }}><View style={[{ width: 'max-content', maxWidth: 360 }, !tooltip && { padding: 10 }, style]}>{children}</View></Bubble>
})
const CalloutSubview = forwardRef(({ onPress, style, children, ...props }, ref) => <View {...props} ref={ref} style={style} onClick={() => onPress?.(eventOf({ action: 'callout-inside-press' }))}>{children}</View>)

/** Pictures that are drawn on a map, each asked for once. */
const pictures = new Map()
function pictureOf(url, map) {
  if (!pictures.has(url)) pictures.set(url, Object.assign(new window.Image(), { decoding: 'async', onload: () => map.changed(), src: url }))
  const picture = pictures.get(url)
  return picture.complete && picture.naturalWidth ? picture : undefined
}
const Overlay = shapeOf('Overlay', ({ image, bounds, opacity = 1, bearing = 0 }) => {
  const corners = map => map.path(bounds.map(([latitude, longitude]) => project({ latitude, longitude })))
  return {
    action: 'overlay-press',
    draw(ctx, map) {
      const picture = bounds && image && pictureOf(sourceOf(image)?.uri, map)
      if (!picture) return
      const [[x, y], [toX, toY]] = corners(map)
      ctx.globalAlpha = opacity
      ctx.translate((x + toX) / 2, (y + toY) / 2)
      ctx.rotate(bearing * Math.PI / 180)
      ctx.drawImage(picture, -Math.abs(toX - x) / 2, -Math.abs(toY - y) / 2, Math.abs(toX - x), Math.abs(toY - y))
    },
    hit(x, y, map) { const [a, b] = corners(map); return (x - a[0]) * (x - b[0]) < 0 && (y - a[1]) * (y - b[1]) < 0 },
  }
})
const Heatmap = shapeOf('Heatmap', ({ points = [], radius = 20, opacity = 0.7, gradient }) => ({
  draw(ctx, map) {
    const { width, height } = map.size, spots = new OffscreenCanvas(Math.ceil(width / 2), Math.ceil(height / 2)), inner = spots.getContext('2d'), most = Math.max(...points.map(one => one.weight ?? 1), 1)
    inner.scale(0.5, 0.5)
    for (const one of points) {
      const [x, y] = map.at(one), shade = inner.createRadialGradient(x, y, 0, x, y, radius * 1.5)
      shade.addColorStop(0, `rgba(0,0,0,${0.55 * (one.weight ?? 1) / most})`)
      shade.addColorStop(1, 'rgba(0,0,0,0)')
      inner.fillStyle = shade
      inner.fillRect(x - radius * 1.5, y - radius * 1.5, radius * 3, radius * 3)
    }
    // How much there is at a point picks its colour from a row of them.
    const row = new OffscreenCanvas(256, 1).getContext('2d'), line = row.createLinearGradient(0, 0, 256, 0), { colors = ['rgb(102,225,0)', 'rgb(255,0,0)'], startPoints = [0.2, 1] } = gradient ?? {}
    colors.forEach((one, index) => line.addColorStop(Math.min(Math.max(startPoints[index] ?? 1, 0), 1), color(one)))
    row.fillStyle = line
    row.fillRect(0, 0, 256, 1)
    const shades = row.getImageData(0, 0, 256, 1).data, picture = inner.getImageData(0, 0, spots.width, spots.height)
    for (let at = 0; at < picture.data.length; at += 4) { const much = picture.data[at + 3]; if (much) { picture.data.set(shades.subarray(much * 4, much * 4 + 3), at); picture.data[at + 3] = Math.min(much * 2.5, 255) } }
    inner.putImageData(picture, 0, 0)
    ctx.globalAlpha = opacity
    ctx.drawImage(spots, 0, 0, width, height)
  },
}))

/** The first square that was asked for, by the address of a server. */
const servers = new Map()
/** Squares of a map from a server. Without one that answers, the drawn map stays. */
const tilesOf = (name, addressOf) => shapeOf(name, props => {
  const { minimumZ = 0, maximumZ = 20, maximumNativeZ = maximumZ, tileSize = 256, opacity = 1, flipY } = props
  return {
    zIndex: props.zIndex ?? -1,
    draw(ctx, map) {
      const z = Math.min(Math.round(map.zoom + Math.log2(256 / tileSize)), maximumNativeZ), world = 2 ** z, scale = side * 2 ** (map.zoom - z), far = Math.hypot(map.size.width, map.size.height) / 2 / scale
      if (z < minimumZ || map.zoom > maximumZ + 1 || !props.urlTemplate) return
      let first = servers.get(props.urlTemplate)
      ctx.save()
      ctx.globalAlpha = opacity
      ctx.translate(map.size.width / 2, map.size.height / 2)
      ctx.rotate(-map.heading * Math.PI / 180)
      for (let row = Math.max(Math.floor(map.y * world - far), 0); row <= Math.min(Math.floor(map.y * world + far), world - 1); row++) for (let column = Math.floor(map.x * world - far); column <= Math.floor(map.x * world + far); column++) {
        const url = addressOf(props.urlTemplate, ((column % world) + world) % world, flipY ? world - 1 - row : row, z, tileSize)
        // Nothing comes from a server that isn't there, so the others wait for the first one.
        if (first && url !== first && !pictures.get(first).naturalWidth) continue
        if (!first) servers.set(props.urlTemplate, first = url)
        const picture = pictureOf(url, map)
        if (picture) ctx.drawImage(picture, (column - map.x * world) * scale, (row - map.y * world) * scale, scale + 0.5, scale + 0.5)
      }
      ctx.restore()
    },
  }
})
const UrlTile = tilesOf('UrlTile', (template, x, y, z) => template.replace(/\{(?:x|y|z|s)\}/g, one => ({ '{x}': x, '{y}': y, '{z}': z, '{s}': 'abc'[(x + y) % 3] })[one]))
const WMSTile = tilesOf('WMSTile', (template, x, y, z, size) => {
  const half = 20037508.342789244, step = half * 2 / 2 ** z
  return template.replace(/\{(\w+)\}/g, (all, name) => ({ minX: x * step - half, maxX: (x + 1) * step - half, minY: half - (y + 1) * step, maxY: half - y * step, width: size, height: size })[name] ?? all)
})
const LocalTile = forwardRef(() => null)

const edges = ['latitude', 'longitude', 'latitudeDelta', 'longitudeDelta']
/** A region whose numbers can be animated. */
class AnimatedRegion extends Object.getPrototypeOf(RNAnimated.ValueXY) {
  constructor(from = {}) {
    super()
    for (const name of edges) this[name] = from[name] instanceof RNAnimated.Value ? from[name] : new RNAnimated.Value(from[name] ?? 0)
    this._regionListeners = {}
  }
  setValue(value) { for (const name of edges) if (value[name] !== undefined) this[name].setValue(value[name]) }
  setOffset(offset) { for (const name of edges) this[name].setOffset(offset[name] ?? 0) }
  flattenOffset() { for (const name of edges) this[name].flattenOffset() }
  __getValue() { return Object.fromEntries(edges.map(name => [name, this[name].__getValue()])) }
  __attach() { for (const name of edges) this[name].__addChild(this); super.__attach?.() }
  __detach() { for (const name of edges) this[name].__removeChild(this); super.__detach?.() }
  stopAnimation(callback) { for (const name of edges) this[name].stopAnimation(); callback?.(this.__getValue()) }
  addListener(callback) { const id = String(Math.random()), tell = () => callback(this.__getValue()); this._regionListeners[id] = edges.map(name => this[name].addListener(tell)); return id }
  removeListener(id) { edges.forEach((name, index) => this[name].removeListener(this._regionListeners[id]?.[index])); delete this._regionListeners[id] }
  spring(config) { return this.#together('spring', config) }
  timing(config) { return this.#together('timing', config) }
  #together(kind, { toValue: _, ...config }) { return RNAnimated.parallel(edges.filter(name => config[name] !== undefined).map(name => RNAnimated[kind](this[name], { useNativeDriver: false, ...config, toValue: config[name] }))) }
}

const pointOf = ([longitude, latitude]) => ({ latitude, longitude })
/** Everything in a GeoJSON file, with its own colours if it has some. */
function Geojson({ geojson, color: own, fillColor, strokeColor, strokeWidth, title, markerComponent, onPress, image, anchor, centerOffset, ...rest }) {
  const parts = ({ type, coordinates, geometries }) => ({
    Point: () => [['point', pointOf(coordinates)]], MultiPoint: () => coordinates.map(one => ['point', pointOf(one)]), LineString: () => [['polyline', coordinates.map(pointOf)]], MultiLineString: () => coordinates.map(one => ['polyline', one.map(pointOf)]),
    Polygon: () => [['polygon', ...coordinates.map(one => one.map(pointOf))]], MultiPolygon: () => coordinates.map(one => ['polygon', ...one.map(ring => ring.map(pointOf))]), GeometryCollection: () => geometries.flatMap(parts),
  })[type]?.() ?? []
  return (geojson?.features ?? []).flatMap((feature, index) => (feature.geometry ? parts(feature.geometry) : []).map(([type, coordinates, ...holes], part) => {
    const { properties } = feature, overlay = { feature, coordinates, type, ...(type === 'polygon' && { holes: holes.length ? holes : undefined }) }, key = `${index}/${part}`, press = () => onPress?.(overlay)
    const line = { ...rest, coordinates, onPress: press, strokeColor: strokeColor ?? properties?.stroke, strokeWidth: strokeWidth ?? properties?.['stroke-width'] }
    if (type === 'point') return <Marker key={key} {...{ ...rest, title, image, anchor, centerOffset }} coordinate={coordinates} pinColor={own ?? properties?.['marker-color']} onPress={press}>{markerComponent}</Marker>
    return type === 'polyline' ? <Polyline key={key} {...line} /> : <Polygon key={key} {...line} holes={overlay.holes} fillColor={fillColor ?? properties?.fill} />
  }))
}

const AnimatedMapView = RNAnimated.createAnimatedComponent(MapView), MarkerAnimated = RNAnimated.createAnimatedComponent(Marker), OverlayAnimated = RNAnimated.createAnimatedComponent(Overlay)
Marker.Animated = MarkerAnimated
Overlay.Animated = OverlayAnimated
Object.assign(MapView, { Marker, Polyline, Polygon, Circle, Overlay, Heatmap, UrlTile, WMSTile, LocalTile, Callout, CalloutSubview, Geojson, Animated: AnimatedMapView, AnimatedRegion, MAP_TYPES })
export {
  AnimatedMapView as Animated, AnimatedMapView, AnimatedRegion, Callout, Callout as MapCallout, CalloutSubview, CalloutSubview as MapCalloutSubview, Circle, Circle as MapCircle, Geojson, Heatmap, Heatmap as MapHeatmap, LocalTile, LocalTile as MapLocalTile, Marker, Marker as MapMarker, MarkerAnimated,
  Overlay, Overlay as MapOverlay, OverlayAnimated, Polygon, Polygon as MapPolygon, Polyline, Polyline as MapPolyline, UrlTile, UrlTile as MapUrlTile, WMSTile, WMSTile as MapWMSTile,
}
export default MapView
