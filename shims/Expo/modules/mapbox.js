// The native halves of Mapbox's packages, of its older one and of MapLibre's before version 11: one family, whose parts only start with other letters.
import { forwardRef, useState } from 'react'
import { passes, plainStyle } from '../kit/map/expressions'
import { zoomOut } from '../kit/map/layers'
import { eventOf } from '../kit/map/shapes'
import { position } from '../native/system/place'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { Callout, Camera, Layer, Marker, Nothing, PictureOver, Pictures, Puck, Shapes, StyledMap, Tiles, asFile, copied, emit, follower, offline, ownOf, pair, pictureOfMap, useOwn, whenReady } from './map-views'

const parse = value => { try { return typeof value === 'string' ? JSON.parse(value) : value ?? undefined } catch { return undefined } }
const pointOf = ([longitude, latitude], properties = {}) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [longitude, latitude] }, properties })
/** Two corners as a list of points, as one list. */
const cornersOf = value => { const all = parse(value)?.features?.map(one => one.geometry.coordinates); return all && [Math.min(...all.map(one => one[0])), Math.min(...all.map(one => one[1])), Math.max(...all.map(one => one[0])), Math.max(...all.map(one => one[1]))] }
const known = value => value ?? undefined
const names = ['RegionWillChange', 'RegionIsChanging', 'RegionDidChange', 'CameraChanged', 'MapIdle', 'UserLocationUpdated', 'WillStartLoadingMap', 'DidFinishLoadingMap', 'DidFailLoadingMap', 'MapLoadingError', 'WillStartRenderingFrame', 'DidFinishRenderingFrame', 'DidFinishRenderingFrameFully', 'WillStartRenderingMap', 'DidFinishRenderingMap', 'DidFinishRenderingMapFully', 'DidFinishLoadingStyle']
const events = { MapClick: 'press', MapLongClick: 'longpress', ...Object.fromEntries(names.map(name => [name, name.toLowerCase()])) }
const same = (...all) => Object.fromEntries(all.map(name => [name, name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()]))

/** A camera's stop as both the old and the new one write it. */
function stopOf(stop) {
  if (!stop) return undefined
  const has = ['Top', 'Right', 'Bottom', 'Left'].filter(side => known(stop[`padding${side}`] ?? stop[`boundsPadding${side}`]) !== undefined)
  return {
    center: known(parse(stop.centerCoordinate)?.geometry?.coordinates), bounds: cornersOf(stop.bounds), zoom: known(stop.zoom), bearing: known(stop.heading), pitch: known(stop.pitch), duration: known(stop.duration) ?? 0, easing: [, 'fly', 'ease', 'linear', 'none', 'none'][stop.mode] ?? 'ease',
    padding: has.length ? Object.fromEntries(has.map(side => [side.toLowerCase(), stop[`padding${side}`] ?? stop[`boundsPadding${side}`]])) : undefined,
  }
}
/** Goes from one stop to the next. */
async function drive(own, stop) { for (const one of stop?.stops ?? [stop]) if (one) await new Promise(done => { const next = stopOf(one); own.unfollow(); own.go(next, done); setTimeout(done, next.duration + 200) }) }
const boundsOf = ([west, south, east, north]) => [[east, north], [west, south]]

const family = (prefix, modules, { isNew } = {}) => {
  const MapView = forwardRef(function MapView({ styleURL, mapStyle, scrollEnabled, zoomEnabled, rotateEnabled, compassEnabled, scaleBarEnabled, contentInset, tintColor, style, testID, children, onPress, onLongPress, onMapChange, onCameraChanged }, ref) {
    const change = (name, payload = {}) => onMapChange?.(eventOf({ type: events[name], payload })), inset = [contentInset].flat().filter(Number.isFinite), [top = 0, right = top, bottom = top, left = right] = inset
    const region = name => ({ center, zoom, bearing, pitch, bounds }, isGesture) => change(name, pointOf(center, { zoomLevel: zoom, heading: bearing, pitch, animated: !isGesture, isUserInteraction: isGesture, isAnimatingFromUserInteraction: false, visibleBounds: boundsOf(bounds) }))
    const camera = ({ center, zoom, bearing, pitch, bounds }, isGesture) => { const [ne, sw] = boundsOf(bounds); return { properties: { center, zoom, heading: bearing, pitch, bounds: { ne, sw } }, gestures: { isGestureActive: isGesture }, timestamp: Date.now() } }
    const spot = ({ lngLat, point: [x, y] }) => pointOf(lngLat, { screenPointX: x, screenPointY: y })
    return (
      <StyledMap
        ref={ref} styleText={typeof mapStyle === 'object' ? JSON.stringify(mapStyle) : mapStyle ?? styleURL} {...{ style, testID, compass: compassEnabled ?? !isNew, scale: scaleBarEnabled ?? isNew, tint: tintColor ?? undefined, inset: inset.length ? { top, right, bottom, left } : undefined }}
        canScroll={scrollEnabled !== false} canZoom={zoomEnabled !== false} canRotate={rotateEnabled !== false}
        on={{
          start() { change('WillStartLoadingMap'); change('WillStartRenderingMap') },
          ready() { for (const name of ['DidFinishLoadingStyle', 'DidFinishRenderingFrame', 'DidFinishRenderingFrameFully', 'DidFinishLoadingMap', 'DidFinishRenderingMap', 'DidFinishRenderingMapFully']) change(name) },
          press(where, touched) { if (touched) touched.press(eventOf({ type: 'shapesourcelayerpress', payload: { features: copied(touched.features), coordinates: { longitude: where.lngLat[0], latitude: where.lngLat[1] }, point: { x: where.point[0], y: where.point[1] } } })); else onPress?.(eventOf({ type: events.MapClick, payload: spot(where) })) },
          hold: where => onLongPress?.(eventOf({ type: events.MapLongClick, payload: spot(where) })), will: region('RegionWillChange'),
          // The newer one has no events for these, only for what the camera does.
          is(view, isGesture) { onCameraChanged?.(eventOf({ type: events.CameraChanged, payload: camera(view, isGesture) })); if (isNew) change('CameraChanged', camera(view, isGesture)); else region('RegionIsChanging')(view, isGesture) },
          did(view, isGesture) { region('RegionDidChange')(view, isGesture); if (isNew) change('MapIdle', camera(view, isGesture)) },
        }}
      >
        {children}
      </StyledMap>
    )
  })
  const Eye = forwardRef(function Eye({ defaultStop, stop, minZoomLevel, maxZoomLevel, maxBounds, followUserLocation, followUserMode, followZoomLevel, followPitch, followHeading, followPadding, onUserTrackingModeChange }, ref) {
    const own = useOwn(), [more, setMore] = useState({})
    const now = { minZoomLevel, maxZoomLevel, maxBounds, followUserLocation, followUserMode, followZoomLevel, followPitch, followHeading, ...more }, { paddingTop: top, paddingRight: right, paddingBottom: bottom, paddingLeft: left } = followPadding ?? {}
    const mode = { compass: 'heading', course: 'course' }[now.followUserMode] ?? 'default'
    return (
      <Camera
        ref={ref} first={stopOf(defaultStop)} stop={stopOf(stop?.stops ? stop.stops.at(-1) : stop)} limits={{ minZoom: known(now.minZoomLevel), maxZoom: known(now.maxZoomLevel), bounds: cornersOf(now.maxBounds) }}
        follow={now.followUserLocation ? { mode, zoom: known(now.followZoomLevel), pitch: known(now.followPitch), bearing: known(now.followHeading), padding: followPadding ? { top, right, bottom, left } : undefined } : undefined}
        onFollow={told => { const payload = { followUserLocation: told !== null, followUserMode: told === null ? null : now.followUserMode ?? 'normal' }; onUserTrackingModeChange?.(eventOf({ type: 'usertrackingmodechange', payload, payloadRenamed: payload })) }}
        commands={{ setNativeProps({ stop: next, ...others }) { if (Object.keys(others).length) setMore(all => ({ ...all, ...others })); if (next) whenReady({ mapState: own }).then(() => drive(own, next)) } }}
      />
    )
  })
  const ShapeSource = forwardRef(({ id, url, shape, cluster, clusterRadius, clusterMaxZoomLevel, clusterMinPoints, clusterProperties, maxZoomLevel, hitbox, hasPressListener, children, ...props }, ref) => (
    <Shapes ref={ref} {...{ id, hitbox: known(hitbox), children }} data={shape ?? url} cluster={cluster ? { radius: known(clusterRadius), most: known(clusterMaxZoomLevel) ?? (known(maxZoomLevel) ?? 18) - 1, least: known(clusterMinPoints), own: clusterProperties } : undefined} onPress={hasPressListener ? props.onMapboxShapeSourcePress ?? props.onPress : undefined} />
  ))
  const layer = type => forwardRef(({ id, sourceID, filter, reactStyle, minZoomLevel, maxZoomLevel, aboveLayerID, belowLayerID, layerIndex }, ref) => <Layer ref={ref} {...{ id, type, source: sourceID, filter: known(filter), style: plainStyle(reactStyle), minZoom: known(minZoomLevel), maxZoom: known(maxZoomLevel), above: known(aboveLayerID), below: known(belowLayerID), index: known(layerIndex) }} />)
  const PointAnnotation = forwardRef(({ id, coordinate, anchor, selected, draggable, title, style, testID, children, ...props }, ref) => {
    const tell = name => ({ lngLat, point: [x, y] }) => (props[`onMapbox${name}`] ?? props[`on${name.replace('PointAnnotation', '')}`])?.(eventOf({ type: name.toLowerCase(), payload: pointOf(lngLat, { id, screenPointX: x, screenPointY: y }) }))
    return <Marker ref={ref} isPin {...{ anchor, draggable, title, style, testID, children, selected: known(selected) }} lngLat={parse(coordinate)?.geometry?.coordinates} on={{ select: tell('PointAnnotationSelected'), deselect: tell('PointAnnotationDeselected'), dragStart: tell('PointAnnotationDragStart'), drag: tell('PointAnnotationDrag'), dragEnd: tell('PointAnnotationDragEnd') }} />
  })
  const MarkerView = forwardRef(({ coordinate, anchor, style, testID, minZoom, maxZoom, isSelected, children }, ref) => { const at = parse(coordinate); return <Marker ref={ref} {...{ anchor, style, testID, children, minZoom: known(minZoom), maxZoom: known(maxZoom), zIndex: isSelected ? 1 : 0 }} lngLat={at?.geometry?.coordinates ?? at} /> })
  const Raster = forwardRef(({ id, url, tileUrlTemplates, tileSize, minZoomLevel, maxZoomLevel, tms, children }, ref) => <Tiles ref={ref} {...{ id, children, tiles: tileUrlTemplates ?? (/\{z\}/.test(url) ? [url] : undefined), tileSize: known(tileSize), minzoom: known(minZoomLevel), maxzoom: known(maxZoomLevel), scheme: tms ? 'tms' : 'xyz' }} />)
  // One gives a picture as its address, as a source with a scale, or as what it found for its `image`.
  const pictureOf = one => { const { resolvedImage, image, url, uri, scale, sdf } = typeof one === 'string' ? { uri: one } : one ?? {}; return { uri: resolvedImage?.uri ?? uri ?? url ?? image?.uri ?? image, scale: scale ?? resolvedImage?.scale ?? image?.scale ?? 1, sdf: !!sdf } }
  const Images = forwardRef(({ images, onImageMissing, children }, ref) => <Pictures ref={ref} children={children} images={Object.fromEntries(Object.entries(images ?? {}).map(([name, one]) => [name, pictureOf(one)]))} onMissing={imageKey => { const payload = { imageKey }; onImageMissing?.(eventOf({ type: 'missingimage', payload, payloadRenamed: payload })) }} />)

  const views = {
    MapView, AndroidTextureMapView: MapView, Camera: Eye, ShapeSource, PointAnnotation, MarkerView, Callout, Images, RasterSource: Raster, NativeUserLocation: forwardRef((_, ref) => <Puck ref={ref} />),
    ImageSource: forwardRef(({ id, url, coordinates, children }, ref) => <PictureOver ref={ref} {...{ id, url, children }} corners={parse(coordinates)} />),
    MarkerViewContent: forwardRef(({ children }, _) => children), Viewport: Nothing, CameraGestureObserver: Nothing, CustomLocationProvider: Nothing, Image: Nothing, PointAnnotationManager: Nothing,
    ...Object.fromEntries(['VectorSource', 'RasterDemSource', 'RasterArraySource', 'Light', 'StyleImport', 'Terrain', 'Atmosphere', 'Models', 'Rain', 'Snow'].map(name => [name, Nothing])),
    ...Object.fromEntries(['fill', 'line', 'circle', 'symbol', 'heatmap', 'fill-extrusion', 'raster', 'background', 'hillshade', 'sky', 'model', 'raster-particle'].map(type => [`${type.replace(/(?:^|-)(\w)/g, (_, letter) => letter.toUpperCase())}Layer`, layer(type)])),
  }
  provideViews(Object.fromEntries(Object.entries(views).map(([name, view]) => [`${prefix}${name}`, view])))

  const states = (own, source) => { if (!own.states.has(source)) own.states.set(source, {}); return own.states.get(source) }
  const found = (own, box, filter, layers) => ({ data: { type: 'FeatureCollection', features: copied(own.inside(box, { layers, filter }).map(one => one.feature)) } })
  const map = {
    takeSnap: async (own, isKept) => ({ uri: asFile(await own.picture(), !isKept) }), getPointInView: (own, [longitude, latitude]) => ({ pointInView: own.board.at({ longitude, latitude }) }), getCoordinateFromView: (own, [x, y]) => ({ coordinateFromView: pair(own.board.coordinate(x, y)) }),
    getVisibleBounds: own => ({ visibleBounds: boundsOf(own.view().bounds) }), getZoom: own => ({ zoom: own.view().zoom }), getCenter: own => ({ center: own.view().center }), clearData: () => null, showAttribution: () => null, setHandledMapChangedEvents: () => null,
    queryRenderedFeaturesAtPoint: (own, [x, y], filter, layers) => found(own, [x, y, x, y], filter, layers),
    queryRenderedFeaturesInRect: (own, area, filter, layers) => found(own, area?.length ? [Math.min(area[1], area[3]), Math.min(area[0], area[2]), Math.max(area[1], area[3]), Math.max(area[0], area[2])] : [0, 0, own.board.size.width, own.board.size.height], filter, layers),
    querySourceFeatures: (own, source, filter) => ({ data: { type: 'FeatureCollection', features: copied(own.features(source, zoomOut(own.board.zoom)).filter(feature => passes(filter, { feature, zoom: zoomOut(own.board.zoom) }))) } }),
    queryTerrainElevation: () => ({ data: position().altitude }), setSourceVisibility(own, isShown, source) { own.hidden[isShown ? 'delete' : 'add'](source); own.changed() },
    setStyleLayerProperty(own, id, name, { value }) { const one = own.layers.find(layer => layer.id === id); if (!one) throw new Error(`There is no layer ${id}.`); one.style = { ...one.style, [name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())]: value }; own.changed() },
    setFeatureState(own, id, state, source) { const all = states(own, source); all[id] = { ...all[id], ...state }; own.changed() }, getFeatureState: (own, id, source) => ({ featureState: states(own, source)[id] ?? {} }),
    removeFeatureState(own, id, key, source) { const all = states(own, source); if (key === null || key === undefined) delete all[id]; else if (all[id]) delete all[id][key]; own.changed() },
  }
  const groups = view => ownOf(view).groups(view.sourceId), idOf = value => { const one = parse(value); return one?.properties?.cluster_id ?? one }, list = features => ({ data: { type: 'FeatureCollection', features: copied(features) } })
  const change = async (view, run) => { const own = ownOf(view), source = own.sources.get(view.sourceId); own.source(view.sourceId, { features: run(source.features) }) }
  const shapes = {
    getClusterExpansionZoom: async (view, one) => ({ data: groups(view).opens(idOf(one)) }), getClusterLeaves: async (view, one, limit, offset) => list(groups(view).leaves(idOf(one), limit, offset)), getClusterChildren: async (view, one) => list(groups(view).children(idOf(one))),
    features: async (view, filter) => list((ownOf(view).sources.get(view.sourceId)?.features ?? []).filter(feature => passes(filter, { feature, zoom: 0 }))),
    addFeatures: (view, text) => change(view, all => [...all, ...parse(text).features]), removeFeatures: (view, ids) => change(view, all => all.filter(one => !ids.map(String).includes(String(one.id)))),
    updateFeatures: (view, text) => { const next = parse(text).features; return change(view, all => all.map(one => next.find(other => other.id === one.id) ?? one)) },
  }
  const camera = {
    updateCameraStop: async (view, stop) => drive(await whenReady(view), stop),
    moveBy: async (view, x, y, mode, duration = 0) => { const own = await whenReady(view), { width, height } = own.board.size; await drive(own, { centerCoordinate: pointOf(pair(own.board.coordinate(width / 2 - x, height / 2 - y))), duration, mode }) },
    scaleBy: async (view, x, y, mode, duration = 0, factor = 1) => { const own = await whenReady(view); own.board.go({ zoom: own.board.zoom + Math.log2(factor) }, duration, { around: [x, y] }) },
  }
  const listeners = new Set(), place = follower(one => { emit('userLocationUpdated', one); for (const tell of listeners) tell({ type: 'userLocationUpdated', payload: one }) })
  const constants = {
    StyleURL: {
      Default: 'https://demotiles.maplibre.org/style.json', Street: 'mapbox://styles/mapbox/streets-v11', Outdoors: 'mapbox://styles/mapbox/outdoors-v11', Light: 'mapbox://styles/mapbox/light-v10', Dark: 'mapbox://styles/mapbox/dark-v10', Satellite: 'mapbox://styles/mapbox/satellite-v9', SatelliteStreet: 'mapbox://styles/mapbox/satellite-streets-v11',
      TrafficDay: 'mapbox://styles/mapbox/navigation-preview-day-v4', TrafficNight: 'mapbox://styles/mapbox/navigation-preview-night-v4', ...isNew && { Standard: 'mapbox://styles/mapbox/standard' },
    },
    EventTypes: events, LocationCallbackName: { Update: 'userLocationUpdated' }, OfflineCallbackName: { Progress: 'mapboxOfflineRegionProgress', Error: 'mapboxOfflineRegionError' }, OfflinePackDownloadState: { Inactive: 'inactive', Active: 'active', Complete: 'complete', Unknown: 'unknown' },
    UserTrackingModes: { None: 0, Follow: 1, FollowWithHeading: 2, FollowWithCourse: 3 }, UserLocationVerticalAlignment: { Center: 0, Top: 1, Bottom: 2 }, CameraModes: { Flight: 1, Ease: 2, Linear: 3, Move: 4, None: 5 }, StyleSource: { DefaultSourceID: 'composite' }, TileServers: { Mapbox: 'mapbox' }, Implementation: { Library: 'maplibre' },
    LineJoin: same('Bevel', 'Round', 'Miter'), LineCap: same('Butt', 'Round', 'Square'), LineTranslateAnchor: same('Map', 'Viewport'), FillTranslateAnchor: same('Map', 'Viewport'), FillExtrusionTranslateAnchor: same('Map', 'Viewport'), CirclePitchScale: same('Map', 'Viewport'), CircleTranslateAnchor: same('Map', 'Viewport'), CirclePitchAlignment: same('Map', 'Viewport'),
    SymbolPlacement: same('Point', 'Line'), IconRotationAlignment: same('Auto', 'Map', 'Viewport'), IconTextFit: same('None', 'Width', 'Height', 'Both'), IconPitchAlignment: same('Auto', 'Map', 'Viewport'), IconTranslateAnchor: same('Map', 'Viewport'), TextPitchAlignment: same('Auto', 'Map', 'Viewport'), TextRotationAlignment: same('Auto', 'Map', 'Viewport'), TextTranslateAnchor: same('Map', 'Viewport'),
    TextJustify: same('Center', 'Left', 'Right'), TextTransform: same('None', 'Lowercase', 'Uppercase'), TextAnchor: same('Center', 'Left', 'Right', 'Top', 'Bottom', 'TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'), IconAnchor: same('Center', 'Left', 'Right', 'Top', 'Bottom', 'TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'), LightAnchor: same('Map', 'Viewport'),
  }
  const asked = Object.fromEntries(Object.entries(map).map(([name, run]) => [name, async (view, ...rest) => run(await whenReady(view), ...rest)]))
  let token = null
  provide({
    [`${modules}Module`]: silent({ ...constants, setAccessToken: async next => token = next, getAccessToken: async () => token }),
    [`${modules}MapView`]: asked, [`${modules}MapViewModule`]: asked,
    [`${modules}ShapeSource`]: shapes, [`${modules}ShapeSourceModule`]: shapes, [`${modules}CameraModule`]: camera,
    [`${modules}LocationModule`]: silent({ start: place.start, stop: place.stop, setMinDisplacement: place.setMinDisplacement, getLastKnownLocation: async () => place.now(), onLocationUpdate(tell) { listeners.add(tell); return { remove: () => listeners.delete(tell) } } }),
    [`${modules}OfflineModule`]: offline(), [`${modules}OfflineModuleLegacy`]: offline(),
    [`${modules}SnapshotModule`]: { takeSnap: async ({ styleURL, styleJSON, width, height, zoomLevel, pitch, heading, writeToDisk, ...options }) => asFile(await pictureOfMap({ width, height, styleText: styleJSON ?? styleURL, zoom: zoomLevel, pitch, bearing: heading, center: parse(options.centerCoordinate)?.geometry?.coordinates, bounds: cornersOf(options.bounds) }), !writeToDisk) },
    ...Object.fromEntries(['Logging', 'ImageModule', 'PointAnnotationModule', 'TileStoreModule', 'ViewportModule', 'MovePointShapeAnimatorModule', 'ChangeLineOffsetsShapeAnimatorModule', 'VectorSource', 'Images', 'PointAnnotation', 'Camera'].map(name => [`${modules}${name}`, silent()])),
  })
}
family('RNMBX', 'RNMBX', { isNew: true })
family('RCTMGL', 'MGL')
family('MLRN', 'MLRN')
