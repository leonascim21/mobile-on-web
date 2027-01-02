// The map of SwiftUI in expo-maps, drawn as the one of react-native-maps.
import { forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { View, useColorScheme } from 'react-native'
import { Board, MapBoard, cameraFor, usePlace } from '../kit/map/board'
import { looks } from '../kit/map/draw'
import { Pin } from '../kit/map/pins'
import { Circle, Polygon, Polyline, eventOf } from '../kit/map/shapes'
import { project } from '../kit/map/world'
import { cssColor, look } from '../kit/style'
import { position } from './system/place'

/** A zoom is how often the world is halved, in both directions. */
const regionAt = ({ latitude, longitude }, zoom = 1) => ({ latitude, longitude, latitudeDelta: Math.min(360 / 2 ** zoom, 170), longitudeDelta: 360 / 2 ** zoom })

function Mark({ mark, isOn, onSelect, children, title }) {
  const board = useContext(Board), [place] = usePlace(mark.coordinates)
  return <div ref={place} className="mw-map-place" style={{ zIndex: (isOn ? 1e6 : 0) + Math.round((90 - (mark.coordinates?.latitude ?? 0)) * 100) }} onClick={() => { if (!board.wasFar) onSelect(mark) }}>{children}{title ? <div className="mw-pin-title">{title}</div> : null}</div>
}

const AppleMapsView = forwardRef(function AppleMapsView({ cameraPosition, markers = [], annotations = [], polylines = [], polygons = [], circles = [], uiSettings = {}, properties = {}, colorScheme, style, onMapClick, onMarkerClick, onAnnotationClick, onPolylineClick, onPolygonClick, onCircleClick, onCameraMove, ...props }, ref) {
  const own = useColorScheme(), isDark = colorScheme === 'DARK' || (colorScheme !== 'LIGHT' && own === 'dark'), board = useRef(), [selected, setSelected] = useState(), { mapType = 'STANDARD', isMyLocationEnabled, emphasis } = properties
  const go = (next, time) => board.current.go({ ...cameraFor(regionAt(next?.coordinates ?? position(), next?.zoom ?? 15), board.current.size), heading: 0 }, time)
  const choose = (list, tell) => (id, { zoom, moveCamera = true } = {}) => {
    const one = list.find(one => one.id !== undefined && one.id === id)
    setSelected(one?.id)
    if (!one) return
    if (moveCamera) { const [x, y] = project(one.coordinates); board.current.go(zoom === undefined ? { x, y } : cameraFor(regionAt(one.coordinates, zoom), board.current.size), 350) }
    tell?.(eventOf(one))
  }
  useImperativeHandle(ref, () => ({
    setCameraPosition: async next => go(next, 350), selectMarker: choose(markers, onMarkerClick), selectAnnotation: choose(annotations, onAnnotationClick),
    async openLookAroundAsync() { throw Object.assign(new Error('Look Around is unavailable at this location'), { code: 'ERR_SCENE_UNAVAILABLE_AT_LOCATION' }) },
  }))
  const from = JSON.stringify(cameraPosition), before = useRef(from)
  useEffect(() => { if (from !== before.current) { before.current = from; if (cameraPosition) go(cameraPosition) } }, [from])
  const tell = isGesture => { if (!board.current.size.width) return; const { latitude, longitude, latitudeDelta, longitudeDelta } = board.current.region(); onCameraMove?.(eventOf({ coordinates: { latitude, longitude }, latitudeDelta, longitudeDelta, zoom: Math.log2(360 / longitudeDelta), tilt: board.current.pitch, bearing: board.current.heading })) }
  const options = {
    colors: looks[mapType === 'STANDARD' ? `${emphasis === 'MUTED' ? 'muted' : ''}${isDark ? 'dark' : 'light'}` : 'satellite'], hasNames: mapType !== 'IMAGERY', onMoveEnd: tell,
    onTap(x, y) {
      setSelected(undefined)
      // What is drawn has the tap for itself.
      for (const action of ['polygon-press', 'circle-press', 'polyline-press']) for (const item of board.current.items) if (item.action === action && item.hit?.(x, y, board.current)) return item.tap()
      onMapClick?.(eventOf({ coordinates: board.current.coordinate(x, y) }))
    },
  }
  const select = tell => mark => { setSelected(mark.id ?? mark); tell?.(eventOf(mark)) }, isOn = mark => selected !== undefined && selected === (mark.id ?? mark)
  const start = size => {
    if (cameraPosition?.coordinates) return cameraFor(regionAt(cameraPosition.coordinates, cameraPosition.zoom), size)
    // Without a place, all that is on the map.
    const all = [...markers, ...annotations].map(one => one.coordinates).filter(Boolean)
    if (!all.length) return isMyLocationEnabled ? cameraFor(regionAt(position(), 15), size) : { x: 0.5, y: 0.4, zoom: 2 }
    const north = Math.max(...all.map(one => one.latitude)), south = Math.min(...all.map(one => one.latitude)), east = Math.max(...all.map(one => one.longitude)), west = Math.min(...all.map(one => one.longitude))
    return cameraFor({ latitude: (north + south) / 2, longitude: (east + west) / 2, latitudeDelta: Math.max((north - south) * 1.4, 0.01), longitudeDelta: Math.max((east - west) * 1.4, 0.01) }, size)
  }
  return (
    <View {...props} style={[{ overflow: 'hidden' }, style]}>
      <MapBoard ref={board} className={look(isDark ? 'dark' : 'light')} options={options} hasUser={isMyLocationEnabled} start={start} onReady={() => setTimeout(() => { if (board.current) tell() }, 30)} controls={{ compass: uiSettings.compassEnabled !== false, scale: uiSettings.scaleBarEnabled, me: uiSettings.myLocationButtonEnabled !== false }}>
        {circles.map((one, index) => <Circle key={`c${one.id ?? index}`} center={one.center} radius={one.radius} fillColor={one.color ?? 'rgba(0,136,255,.3)'} strokeColor={one.lineColor ?? 'transparent'} strokeWidth={one.lineWidth ?? 0} onPress={() => onCircleClick?.(eventOf(one))} />)}
        {polygons.map((one, index) => <Polygon key={`g${one.id ?? index}`} coordinates={one.coordinates} fillColor={one.color ?? 'rgba(0,136,255,.3)'} strokeColor={one.lineColor ?? 'transparent'} strokeWidth={one.lineWidth ?? 0} onPress={() => onPolygonClick?.(eventOf(one))} />)}
        {polylines.map((one, index) => <Polyline key={`l${one.id ?? index}`} coordinates={one.coordinates} strokeColor={one.color ?? '#0088ff'} strokeWidth={one.width ?? 10} onPress={() => onPolylineClick?.(eventOf(one))} />)}
        {markers.map((one, index) => <Mark key={`m${one.id ?? index}`} mark={one} isOn={isOn(one)} onSelect={select(onMarkerClick)} title={one.title}><Pin color={cssColor(one.tintColor)} symbol={one.systemImage || undefined} text={one.monogram} isOn={isOn(one)} /></Mark>)}
        {annotations.map((one, index) => (
          <Mark key={`a${one.id ?? index}`} mark={one} isOn={isOn(one)} onSelect={select(onAnnotationClick)}>
            <div style={{ position: 'absolute', transform: `translate(${-(one.anchor?.x ?? 0.5) * 100}%,${-(one.anchor?.y ?? 0.5) * 100}%)`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ minWidth: one.text ? undefined : 50, minHeight: one.text ? undefined : 50, borderRadius: 5, backgroundColor: cssColor(one.backgroundColor) ?? '#fff', color: cssColor(one.textColor) ?? '#000', fontSize: 17, padding: one.text ? 5 : 0, whiteSpace: 'nowrap' }}>{one.text}</div>
              {one.title ? <div className="mw-pin-title" style={{ position: 'static', transform: 'none' }}>{one.title}</div> : null}
            </div>
          </Mark>
        ))}
      </MapBoard>
    </View>
  )
})
export const views = { default: AppleMapsView }
export default {}
