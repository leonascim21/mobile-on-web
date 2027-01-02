// The native half of MapLibre's package, from version 11 on. Its own code for iOS runs on it.
import { forwardRef } from 'react'
import { passes, plainStyle } from '../kit/map/expressions'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { Callout, Camera, Layer, Marker, Nothing, PictureOver, Pictures, Puck, Shapes, StyledMap, Tiles, asFile, copied, follower, offline, ownOf, pair, pictureOfMap, whenReady } from './map-views'

/** An event that goes on to the map, unless the app says no. */
function eventOf(nativeEvent) {
  let isStopped = false
  return { nativeEvent, persist() {}, preventDefault() {}, stopPropagation() { isStopped = true }, isDefaultPrevented: () => false, isPropagationStopped: () => isStopped }
}
const minus = value => (value === undefined || value === -1 ? undefined : value)

const MLRNMapView = forwardRef(function MLRNMapView({ mapStyle, dragPan, touchZoom, touchRotate, doubleTapZoom, compass, scaleBar, contentInset, tintColor, style, testID, children, ...on }, ref) {
  const tell = (name, value = {}) => on[name]?.(eventOf(value))
  const region = name => (view, isGesture) => tell(name, { ...view, animated: !isGesture, userInteraction: isGesture })
  return (
    <StyledMap
      ref={ref} styleText={mapStyle} {...{ style, testID, compass: !!compass, scale: !!scaleBar, inset: contentInset, tint: tintColor }} canScroll={dragPan !== false} canZoom={touchZoom !== false} canRotate={touchRotate !== false} canZoomByTap={doubleTapZoom !== false}
      on={{
        start() { tell('onWillStartLoadingMap'); tell('onWillStartRenderingMap') },
        ready() { for (const name of ['onDidFinishLoadingStyle', 'onDidFinishRenderingFrame', 'onDidFinishRenderingFrameFully', 'onDidFinishLoadingMap', 'onDidFinishRenderingMap', 'onDidFinishRenderingMapFully']) tell(name) },
        press(where, touched) { const event = eventOf({ ...where, ...touched && { features: copied(touched.features) } }); touched?.press(event); if (!event.isPropagationStopped()) on.onPress?.(eventOf(where)) },
        hold: where => tell('onLongPress', where), will: region('onRegionWillChange'), is: region('onRegionIsChanging'), did: region('onRegionDidChange'),
      }}
    >
      {children}
    </StyledMap>
  )
})
const MLRNCamera = forwardRef(({ initialViewState, stop, minZoom, maxZoom, maxBounds, trackUserLocation, onTrackUserLocationChange }, ref) => {
  const isOn = trackUserLocation && trackUserLocation !== 'none', clean = one => one && { ...one, zoom: minus(one.zoom), bearing: minus(one.bearing), pitch: minus(one.pitch), duration: minus(one.duration) }
  return <Camera ref={ref} first={clean(initialViewState)} stop={clean(stop)} limits={{ minZoom: minus(minZoom), maxZoom: minus(maxZoom), bounds: maxBounds }} follow={isOn ? { mode: trackUserLocation, zoom: clean(stop ?? initialViewState)?.zoom } : undefined} onFollow={mode => onTrackUserLocationChange?.(eventOf({ trackUserLocation: mode }))} />
})
const MLRNGeoJSONSource = forwardRef(({ id, data, cluster, clusterRadius, clusterMaxZoom, clusterMinPoints, clusterProperties, maxzoom, hitbox, hasOnPress, onPress, children }, ref) => (
  <Shapes ref={ref} {...{ id, data, hitbox, children }} cluster={cluster ? { radius: minus(clusterRadius), most: minus(clusterMaxZoom) ?? (minus(maxzoom) ?? 18) - 1, least: minus(clusterMinPoints), own: clusterProperties } : undefined} onPress={hasOnPress ? onPress : undefined} />
))
const MLRNLayer = forwardRef(({ id, layerType, source, filter, reactStyle, minzoom, maxzoom, beforeId, afterId, layerIndex }, ref) => <Layer ref={ref} {...{ id, type: layerType, source, filter, style: plainStyle(reactStyle), minZoom: minzoom, maxZoom: maxzoom, below: beforeId, above: afterId, index: layerIndex }} />)
const markOf = (isPin, { id, onPress, onSelect, onDeselect, onDragStart, onDrag, onDragEnd }) => Object.fromEntries(Object.entries({ press: onPress, ...isPin && { select: onSelect, deselect: onDeselect, dragStart: onDragStart, drag: onDrag, dragEnd: onDragEnd } }).map(([name, tell]) => [name, where => tell?.(eventOf({ id, ...where }))]))
const MLRNPointAnnotation = forwardRef(({ lngLat, anchor, offset, selected, draggable, title, style, testID, children, ...props }, ref) => <Marker ref={ref} isPin {...{ lngLat, anchor, offset, selected, draggable, title, style, testID, children }} on={markOf(true, props)} commands={{ refresh() {} }} />)
const MLRNMarkerView = forwardRef(({ lngLat, anchor, offset, style, testID, children, ...props }, ref) => <Marker ref={ref} {...{ lngLat, anchor, offset, style, testID, children }} on={markOf(false, props)} />)

provideViews({
  MLRNMapView, MLRNAndroidTextureMapView: MLRNMapView, MLRNCamera, MLRNGeoJSONSource, MLRNLayer, MLRNPointAnnotation, MLRNMarkerView, MLRNCallout: Callout,
  MLRNVectorSource: Nothing, MLRNRasterDEMSource: Nothing, MLRNRasterSource: Tiles,
  MLRNImageSource: forwardRef(({ coordinates, ...props }, ref) => <PictureOver ref={ref} {...props} corners={coordinates} />),
  MLRNImages: forwardRef(({ images, onImageMissing, children }, ref) => <Pictures ref={ref} {...{ images, children }} onMissing={image => onImageMissing?.(eventOf({ image }))} />),
  MLRNNativeUserLocation: Puck,
})

/** Makes a module of functions that get the map of a view, once it is there. */
const forMap = all => Object.fromEntries(Object.entries(all).map(([name, run]) => [name, async (view, ...rest) => run(await whenReady(view), ...rest)]))
const box = ([[x, y], [toX, toY]]) => [Math.min(x, toX), Math.min(y, toY), Math.max(x, toX), Math.max(y, toY)]
const found = (own, where, layers, filter) => copied(own.inside(where, { layers, filter }).map(one => one.feature))
const sourceOf = view => view.sourceId, groups = view => ownOf(view).groups(sourceOf(view))
const states = (own, source) => { if (!own.states.has(source)) own.states.set(source, {}); return own.states.get(source) }
const listeners = new Set(), where = follower(position => { for (const tell of listeners) tell(position) })

provide({
  MLRNMapViewModule: forMap({
    getViewState: own => own.view(), getCenter: own => own.view().center, getZoom: own => own.view().zoom, getBearing: own => own.view().bearing, getPitch: own => own.view().pitch, getBounds: own => own.view().bounds,
    project: (own, [longitude, latitude]) => own.board.at({ longitude, latitude }), unproject: (own, [x, y]) => pair(own.board.coordinate(x, y)),
    queryRenderedFeaturesWithPoint: (own, [x, y], layers, filter) => found(own, [x, y, x, y], layers, filter),
    queryRenderedFeaturesWithBounds: (own, area, layers, filter) => found(own, area?.length ? box(area) : [0, 0, own.board.size.width, own.board.size.height], layers, filter),
    setSourceVisibility(own, isShown, source) { own.hidden[isShown ? 'delete' : 'add'](source); own.changed() },
    createStaticMapImage: async (own, output) => asFile(await own.picture(), output === 'base64'), showAttribution() {},
  }),
  MLRNCameraModule: forMap({ setStop: (own, stop) => new Promise(done => { own.unfollow(); own.go({ ...stop, zoom: minus(stop.zoom), bearing: minus(stop.bearing), pitch: minus(stop.pitch) }, done); setTimeout(done, (stop.duration ?? 0) + 200) }) }),
  MLRNGeoJSONSourceModule: {
    getData: async (view, filter) => { const own = ownOf(view); return { type: 'FeatureCollection', features: copied((own.sources.get(sourceOf(view))?.features ?? []).filter(one => passes(filter, { feature: one, zoom: 0 }))) } },
    getClusterExpansionZoom: async (view, id) => groups(view).opens(id), getClusterLeaves: async (view, id, limit, offset) => copied(groups(view).leaves(id, limit, offset)), getClusterChildren: async (view, id) => copied(groups(view).children(id)),
    setFeatureState: async (view, id, state) => { const own = ownOf(view), all = states(own, sourceOf(view)); all[id] = { ...all[id], ...state }; own.changed() },
    getFeatureState: async (view, id) => states(ownOf(view), sourceOf(view))[id] ?? null,
    removeFeatureState: async (view, id, key) => { const own = ownOf(view), all = states(own, sourceOf(view)); if (id === null || id === undefined) own.states.delete(sourceOf(view)); else if (key === null || key === undefined) delete all[id]; else if (all[id]) delete all[id][key]; own.changed() },
  },
  MLRNVectorSourceModule: { querySourceFeatures: async () => [], setFeatureState: async () => {}, getFeatureState: async () => null, removeFeatureState: async () => {} },
  MLRNLocationModule: { start: () => where.start(), stop: where.stop, setMinDisplacement: where.setMinDisplacement, getCurrentPosition: async () => where.now(), requestPermissions: async () => {}, onUpdate(tell) { listeners.add(tell); return { remove: () => listeners.delete(tell) } } },
  MLRNStaticMapModule: { createImage: async ({ mapStyle, output, ...options }) => asFile(await pictureOfMap({ styleText: mapStyle, ...options, zoom: minus(options.zoom) }), output === 'base64') },
  MLRNOfflineModule: offline(), MLRNLogModule: silent(), MLRNImagesModule: {}, MLRNNetworkModule: silent(), MLRNTransformRequestModule: silent(),
})
