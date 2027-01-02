// What an app puts on a map of Mapbox or MapLibre: its own places in sources, and layers that say how they look. Drawn on our map.
import { font } from '../style'
import { clustersOf } from './clusters'
import { colorOf, evaluate, passes, toCss } from './expressions'
import { project } from './world'

/** Their squares are twice as large as ours, so the same map is one further out for them. */
export const zoomIn = zoom => zoom + 1, zoomOut = zoom => zoom - 1

const measure = typeof document === 'undefined' ? undefined : document.createElement('canvas').getContext('2d')
const usual = {
  fillColor: '#000', fillOpacity: 1, lineColor: '#000', lineWidth: 1, lineOpacity: 1, lineCap: 'butt', lineJoin: 'miter', lineOffset: 0, lineGapWidth: 0, lineBlur: 0,
  circleColor: '#000', circleRadius: 5, circleOpacity: 1, circleStrokeWidth: 0, circleStrokeColor: '#000', circleStrokeOpacity: 1, circleBlur: 0,
  iconSize: 1, iconAnchor: 'center', iconOffset: [0, 0], iconRotate: 0, iconOpacity: 1, iconColor: '#000', textSize: 16, textColor: '#000', textOpacity: 1, textHaloColor: 'rgba(0,0,0,0)', textHaloWidth: 0, textAnchor: 'center', textOffset: [0, 0], textRotate: 0, textMaxWidth: 10, textLineHeight: 1.2, textTransform: 'none', textJustify: 'center', textLetterSpacing: 0, symbolPlacement: 'point', symbolSpacing: 250,
  heatmapWeight: 1, heatmapIntensity: 1, heatmapRadius: 30, heatmapOpacity: 1, heatmapColor: ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,255,0)', 0.1, 'royalblue', 0.3, 'cyan', 0.5, 'lime', 0.7, 'yellow', 1, 'red'],
  fillExtrusionColor: '#000', fillExtrusionOpacity: 1, backgroundColor: '#000', backgroundOpacity: 1, rasterOpacity: 1,
}
/** The lists of points that a shape is made of. Each is a line, the edge of an area, or one point. */
const linesOf = ({ type, coordinates } = {}) => (type === 'Point' ? [[coordinates]] : type === 'MultiPoint' ? coordinates.map(one => [one]) : type === 'LineString' ? [coordinates] : type === 'MultiLineString' || type === 'Polygon' ? coordinates : type === 'MultiPolygon' ? coordinates.flat() : [])
const placed = new WeakMap()
/** The same in our world, kept as long as the app keeps the place. */
export function worldOf(feature) {
  if (!placed.has(feature)) placed.set(feature, linesOf(feature.geometry).map(line => line.map(([longitude, latitude]) => project({ latitude, longitude }))))
  return placed.get(feature)
}
/** Whatever GeoJSON there is, as a list of places with one shape each. */
export function featuresOf(data) {
  if (!data) return []
  if (data.type === 'FeatureCollection') return (data.features ?? []).flatMap(featuresOf)
  const feature = data.type === 'Feature' ? data : { type: 'Feature', properties: {}, geometry: data }
  if (!feature.geometry) return []
  return feature.geometry.type === 'GeometryCollection' ? feature.geometry.geometries.map(geometry => ({ ...feature, geometry })) : [feature]
}
const isArea = type => /Polygon$/.test(type), isPoint = type => /Point$/.test(type)
const trace = (path, lines, isClosed) => { for (const line of lines) { line.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y))); if (isClosed) path.closePath() } }

/** A line next to another one, to its right if `far` is more than nothing. */
function beside(points, far) {
  if (!far || points.length < 2) return points
  const normals = points.slice(1).map(([x, y], index) => { const [a, b] = [x - points[index][0], y - points[index][1]], long = Math.hypot(a, b) || 1; return [-b / long, a / long] })
  return points.map(([x, y], index) => {
    const a = normals[Math.max(index - 1, 0)], b = normals[Math.min(index, normals.length - 1)], sum = [a[0] + b[0], a[1] + b[1]], scale = Math.min(2 / (sum[0] ** 2 + sum[1] ** 2 || 1), 2)
    return [x + sum[0] * scale * far, y + sum[1] * scale * far]
  })
}
/** Text in lines that are no wider than asked. */
function wrapped(text, wide, widthOf) {
  return text.split('\n').flatMap(one => { const lines = ['']; for (const word of one.split(' ')) { const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word; if (lines.at(-1) && widthOf(next) > wide) lines.push(word); else lines[lines.length - 1] = next } return lines })
}
/** Where a thing of a size is from the point that it is anchored at. */
const cornerOf = (anchor, width, height) => [/left$/.test(anchor) ? 0 : /right$/.test(anchor) ? -width : -width / 2, /^top/.test(anchor) ? 0 : /^bottom/.test(anchor) ? -height : -height / 2]
const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
/** How much of a line from one point to another is in a box: some or nothing. */
function crosses([x, y], [toX, toY], [left, top, right, bottom]) {
  let [from, to] = [0, 1]
  for (const [start, step, low, high] of [[x, toX - x, left, right], [y, toY - y, top, bottom]]) {
    if (!step) { if (start < low || start > high) return false; continue }
    const [a, b] = [(low - start) / step, (high - start) / step].sort((one, other) => one - other)
    from = Math.max(from, a)
    to = Math.min(to, b)
  }
  return from <= to
}

/** All that is on one map. `board` is there once the map is. */
export function makeLayers({ onMissing } = {}) {
  const own = { board: undefined, sources: new Map(), layers: [], images: new Map(), states: new Map(), hidden: new Set(), missing: new Set(), drawn: [], changed: () => own.board?.changed() }
  const sizes = []

  own.source = (id, source) => { own.sources.set(id, { ...own.sources.get(id), ...source, groups: undefined }); own.changed(); return () => { own.sources.delete(id); own.changed() } }
  /** The places of a source as they are at a zoom. */
  own.features = (id, zoom) => {
    const source = own.sources.get(id)
    if (!source?.features) return []
    if (!source.cluster) return source.features
    source.groups ??= clustersOf(source.features.filter(one => one.geometry.type === 'Point'), source.cluster)
    return [...source.groups.at(zoom), ...source.features.filter(one => one.geometry.type !== 'Point')]
  }
  own.groups = id => { own.features(id, 0); const { groups } = own.sources.get(id) ?? {}; if (!groups) throw new Error('The source has no clusters.'); return groups }
  /** Puts a layer over the others, or where it is asked to be. */
  own.layer = layer => {
    const known = own.layers.findIndex(one => one.id === layer.id), [before] = known < 0 ? [] : own.layers.splice(known, 1), { above, below, index } = layer, at = id => own.layers.findIndex(one => one.id === id)
    const place = below && at(below) >= 0 ? at(below) : above && at(above) >= 0 ? at(above) + 1 : Number.isInteger(index) && index >= 0 ? index : before ? known : own.layers.length
    own.layers.splice(place, 0, layer)
    own.changed()
  }
  own.removeLayer = id => { own.layers = own.layers.filter(one => one.id !== id); own.changed() }
  own.addImage = (name, { uri, scale = 1, sdf = false }) => {
    if (own.images.get(name)?.uri === uri || !uri) return
    const picture = new window.Image(), one = { uri, scale, sdf, picture }
    own.images.set(name, one)
    picture.onload = () => { one.isReady = true; own.changed() }
    picture.src = uri
  }
  const stateOf = (source, feature) => own.states.get(source)?.[feature.id]
  const isShown = (layer, zoom) => layer.style.visibility !== 'none' && !own.hidden.has(layer.source) && zoom >= (layer.minZoom ?? 0) && zoom < (layer.maxZoom ?? 24)
  /** What a layer's style says for a place: a function that takes the name of a part. */
  const lookOf = (layer, feature, zoom, more) => {
    const now = { zoom, feature, state: feature && stateOf(layer.source, feature), hasImage: name => own.images.has(name), ...more }
    const look = (name, other = usual[name]) => { const value = layer.style[name], given = () => (other === undefined ? other : evaluate(other, now)); if (value === undefined || value === null) return given(); try { return evaluate(value, now) ?? given() } catch { return given() } }
    look.color = name => { try { return toCss(colorOf(look(name))) } catch { return usual[name] } }
    return look
  }
  const shownOf = (layer, zoom) => own.features(layer.source, zoom).filter(feature => passes(layer.filter, { zoom, feature, state: stateOf(layer.source, feature) }))
  const near = (points, { width, height }, room = 100) => { let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of points) { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y) } return right > -room && bottom > -room && left < width + room && top < height + room }

  const painters = {
    background(ctx, map, layer, zoom) { const look = lookOf(layer, undefined, zoom); ctx.globalAlpha = look('backgroundOpacity'); ctx.fillStyle = look.color('backgroundColor'); ctx.fillRect(0, 0, map.size.width, map.size.height) },
    fill(ctx, map, layer, zoom) {
      const prefix = layer.type === 'fill' ? 'fill' : 'fillExtrusion'
      for (const feature of shownOf(layer, zoom)) {
        if (!isArea(feature.geometry.type)) continue
        const lines = worldOf(feature).map(one => map.path(one))
        if (!near(lines.flat(), map.size)) continue
        const look = lookOf(layer, feature, zoom), edge = layer.style.fillOutlineColor, pattern = own.images.get(look('fillPattern')?.name ?? look('fillPattern')), [x, y] = look('fillTranslate', [0, 0])
        ctx.save()
        ctx.translate(x, y)
        ctx.globalAlpha = look(`${prefix}Opacity`)
        ctx.fillStyle = pattern?.isReady ? ctx.createPattern(pattern.picture, 'repeat') : look.color(`${prefix}Color`)
        ctx.beginPath()
        trace(ctx, lines, true)
        ctx.fill('evenodd')
        if (edge !== undefined || prefix === 'fillExtrusion') { ctx.lineWidth = 1; ctx.strokeStyle = edge === undefined ? 'rgba(0,0,0,.18)' : look.color('fillOutlineColor'); ctx.stroke() }
        ctx.restore()
      }
    },
    line(ctx, map, layer, zoom) {
      for (const feature of shownOf(layer, zoom)) {
        if (isPoint(feature.geometry.type)) continue
        const isClosed = isArea(feature.geometry.type), all = worldOf(feature).map(one => map.path(one))
        if (!near(all.flat(), map.size)) continue
        const look = lookOf(layer, feature, zoom), width = look('lineWidth'), gap = look('lineGapWidth'), blur = look('lineBlur'), dashes = look('lineDasharray', undefined), gradient = layer.style.lineGradient
        if (width <= 0) continue
        ctx.save()
        Object.assign(ctx, { globalAlpha: look('lineOpacity'), lineWidth: width, lineCap: look('lineCap'), lineJoin: look('lineJoin'), miterLimit: 2, strokeStyle: look.color('lineColor'), ...blur > 0 && { filter: `blur(${blur / 2}px)` } })
        if (Array.isArray(dashes) && dashes.length) ctx.setLineDash(dashes.map(one => Math.max(one * width, 0.01)))
        for (const far of gap ? [(gap + width) / 2, -(gap + width) / 2] : [0]) {
          const lines = all.map(one => beside(one, far + look('lineOffset')))
          if (!gradient) { ctx.beginPath(); trace(ctx, lines, isClosed); ctx.stroke(); continue }
          for (const points of lines) {
            const steps = points.slice(1).map(([x, y], index) => Math.hypot(x - points[index][0], y - points[index][1])), long = steps.reduce((a, b) => a + b, 0) || 1, shade = progress => lookOf(layer, feature, zoom, { progress }).color('lineGradient')
            let gone = 0
            ctx.lineCap = 'round'
            steps.forEach((step, index) => {
              if (!step) return
              const [from, to] = [points[index], points[index + 1]], colors = ctx.createLinearGradient(...from, ...to), parts = Math.min(Math.ceil(step / 12), 16)
              for (let part = 0; part <= parts; part++) colors.addColorStop(part / parts, shade((gone + step * part / parts) / long))
              ctx.strokeStyle = colors
              ctx.beginPath()
              trace(ctx, [[from, to]])
              ctx.stroke()
              gone += step
            })
          }
        }
        ctx.restore()
      }
    },
    circle(ctx, map, layer, zoom) {
      const all = shownOf(layer, zoom), key = layer.style.circleSortKey
      for (const feature of key === undefined ? all : inOrder(layer, all, zoom, 'circleSortKey')) for (const [world] of worldOf(feature)) {
        const [x, y] = map.point(world), look = lookOf(layer, feature, zoom), radius = look('circleRadius'), edge = look('circleStrokeWidth'), blur = look('circleBlur'), [right, down] = look('circleTranslate', [0, 0])
        if (!near([[x, y]], map.size, radius + edge)) continue
        ctx.beginPath()
        ctx.arc(x + right, y + down, Math.max(radius, 0), 0, 2 * Math.PI)
        ctx.globalAlpha = look('circleOpacity')
        if (blur > 0) { const shade = ctx.createRadialGradient(x + right, y + down, radius * Math.max(1 - blur, 0), x + right, y + down, radius), [r, g, b] = colorOf(look('circleColor')); shade.addColorStop(0, look.color('circleColor')); shade.addColorStop(1, toCss([r, g, b, 0])); ctx.fillStyle = shade } else ctx.fillStyle = look.color('circleColor')
        ctx.fill()
        if (!edge) continue
        ctx.beginPath()
        ctx.arc(x + right, y + down, radius + edge / 2, 0, 2 * Math.PI)
        Object.assign(ctx, { globalAlpha: look('circleStrokeOpacity'), lineWidth: edge, strokeStyle: look.color('circleStrokeColor') })
        ctx.stroke()
      }
    },
    symbol(ctx, map, layer, zoom) { for (const one of inOrder(layer, shownOf(layer, zoom), zoom, 'symbolSortKey')) for (const spot of spotsOf(layer, one, map, zoom)) drawSymbol(ctx, map, layer, one, spot, zoom) },
    heatmap(ctx, map, layer, zoom) {
      const { width, height } = map.size, base = lookOf(layer, undefined, zoom), spots = new OffscreenCanvas(Math.ceil(width / 2), Math.ceil(height / 2)), inner = spots.getContext('2d', { willReadFrequently: true }), much = base('heatmapIntensity')
      inner.scale(0.5, 0.5)
      inner.globalCompositeOperation = 'lighter'
      for (const feature of shownOf(layer, zoom)) for (const [world] of worldOf(feature)) {
        const [x, y] = map.point(world), look = lookOf(layer, feature, zoom), radius = look('heatmapRadius'), weight = look('heatmapWeight') * much * 0.4
        if (radius <= 0 || weight <= 0 || !near([[x, y]], map.size, radius)) continue
        const shade = inner.createRadialGradient(x, y, 0, x, y, radius)
        // As a bell: most in the middle, and nothing at the edge.
        for (const part of [0, 0.2, 0.4, 0.6, 0.8, 1]) shade.addColorStop(part, `rgba(0,0,0,${part === 1 ? 0 : Math.min(weight * Math.exp(-4.5 * part * part), 1)})`)
        inner.fillStyle = shade
        inner.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      }
      const shades = Array.from({ length: 256 }, (_, index) => { try { return colorOf(lookOf(layer, undefined, zoom, { density: index / 255 })('heatmapColor')).map(one => one * 255) } catch { return [0, 0, 0, 0] } })
      const picture = inner.getImageData(0, 0, spots.width, spots.height)
      for (let at = 0; at < picture.data.length; at += 4) { const density = picture.data[at + 3]; if (density) picture.data.set(shades[density], at) }
      inner.putImageData(picture, 0, 0)
      ctx.globalAlpha = base('heatmapOpacity')
      ctx.drawImage(spots, 0, 0, width, height)
    },
    raster(ctx, map, layer, zoom) {
      const source = own.sources.get(layer.source), look = lookOf(layer, undefined, zoom)
      if (!source) return
      ctx.globalAlpha = look('rasterOpacity')
      if (source.tiles) { source.tiles(ctx, map); return }
      if (!source.picture || !source.corners) return
      const [[x, y], [a, b], , [c, d]] = map.path(source.corners.map(([longitude, latitude]) => project({ latitude, longitude }))), { naturalWidth: wide, naturalHeight: high } = source.picture
      if (!wide) return
      ctx.transform((a - x) / wide, (b - y) / wide, (c - x) / high, (d - y) / high, x, y)
      ctx.drawImage(source.picture, 0, 0)
    },
  }
  painters['fill-extrusion'] = painters.fill
  const inOrder = (layer, all, zoom, name) => (layer.style[name] === undefined ? all : all.map(one => [lookOf(layer, one, zoom)(name, 0), one]).sort((a, b) => a[0] - b[0]).map(one => one[1]))

  /** Where the signs of a place go, and how they are turned: at each point, or along a line. */
  function spotsOf(layer, feature, map, zoom) {
    const look = lookOf(layer, feature, zoom), placement = look('symbolPlacement'), lines = worldOf(feature)
    if (isPoint(feature.geometry.type)) return lines.map(([world]) => ({ at: map.point(world), turn: 0 }))
    if (placement === 'point') return lines.length ? [{ at: map.point(isArea(feature.geometry.type) ? middleOf(lines[0]) : lines[0][Math.floor(lines[0].length / 2)]), turn: 0 }] : []
    return lines.flatMap(line => {
      const points = map.path(line), steps = points.slice(1).map(([x, y], index) => Math.hypot(x - points[index][0], y - points[index][1])), long = steps.reduce((a, b) => a + b, 0), gap = placement === 'line-center' ? Infinity : Math.max(look('symbolSpacing'), 20), count = gap === Infinity ? 1 : Math.min(Math.max(Math.floor(long / gap), long > gap / 4 ? 1 : 0), 200)
      return Array.from({ length: count }, (_, index) => {
        let far = long * (index + 0.5) / count, at = 0
        while (at < steps.length - 1 && far > steps[at]) far -= steps[at++]
        const [[x, y], [toX, toY]] = [points[at], points[at + 1] ?? points[at]], part = steps[at] ? far / steps[at] : 0
        return { at: [x + (toX - x) * part, y + (toY - y) * part], turn: Math.atan2(toY - y, toX - x) }
      })
    })
  }
  const middleOf = line => { let [x, y, sum] = [0, 0, 0]; for (let at = 0; at < line.length - 1; at++) { const [[a, b], [c, d]] = [line[at], line[at + 1]], one = a * d - c * b; x += (a + c) * one; y += (b + d) * one; sum += one * 3 } return Math.abs(sum) > 1e-14 ? [x / sum, y / sum] : line[0] }
  function drawSymbol(ctx, map, layer, feature, { at: [x, y], turn }, zoom) {
    if (!near([[x, y]], map.size, 200)) return
    const look = lookOf(layer, feature, zoom), icon = look('iconImage', undefined), name = icon?.name ?? icon, image = name ? own.images.get(name) : undefined, text = look('textField', undefined)
    if (name && !image && !own.missing.has(name)) { own.missing.add(name); setTimeout(() => onMissing?.(name)) }
    const boxes = [], parts = []
    if (image?.isReady) {
      const size = look('iconSize'), { naturalWidth, naturalHeight } = image.picture, [width, height] = [naturalWidth / image.scale * size, naturalHeight / image.scale * size], [left, top] = cornerOf(look('iconAnchor'), width, height), [right, down] = look('iconOffset')
      const box = [left + right * size, top + down * size, width, height], angle = look('iconRotate') * Math.PI / 180 + (look('iconRotationAlignment', layer.style.symbolPlacement ? 'map' : 'viewport') === 'map' ? turn - (layer.style.symbolPlacement ? 0 : map.heading * Math.PI / 180) : 0)
      if (!look('iconAllowOverlap', false)) boxes.push(around(x, y, box))
      parts.push(() => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle)
        ctx.globalAlpha = look('iconOpacity')
        if (image.sdf) ctx.drawImage(tinted(image, look.color('iconColor')), ...box)
        else ctx.drawImage(image.picture, ...box)
        ctx.restore()
      }, around(x, y, box))
    }
    const words = text?.isFormat ? text.parts.map(one => one.text).join('') : text === undefined || text === null ? '' : String(text).replace(/\{([^{}]+)\}/g, (_, name) => feature.properties?.[name] ?? '')
    if (words) {
      const size = look('textSize'), fonts = [look('textFont', [])].flat().join(' '), how = look('textTransform'), written = how === 'uppercase' ? words.toUpperCase() : how === 'lowercase' ? words.toLowerCase() : words, type = `${/italic/i.test(fonts) ? 'italic ' : ''}${/bold|black|heavy/i.test(fonts) ? 700 : /semi|medium/i.test(fonts) ? 600 : 400} ${size}px ${font}`, spacing = `${look('textLetterSpacing') * size}px`
      Object.assign(measure, { font: type, letterSpacing: spacing })
      const isAlong = layer.style.symbolPlacement && turn !== undefined && layer.style.symbolPlacement !== 'point', lines = isAlong ? [written] : wrapped(written, look('textMaxWidth') * size, one => measure.measureText(one).width), wide = Math.max(...lines.map(one => measure.measureText(one).width)), step = look('textLineHeight') * size, tall = step * lines.length
      const anchor = look('textVariableAnchor', undefined)?.[0] ?? look('textAnchor'), [left, top] = cornerOf(anchor, wide, tall), [right, down] = look('textOffset').map(one => one * size), box = [left + right, top + down, wide, tall], justify = look('textJustify'), colors = [look.color('textColor'), look.color('textHaloColor')], halo = look('textHaloWidth'), alpha = look('textOpacity'), upright = Math.abs(turn) > Math.PI / 2 ? turn + Math.PI : turn, angle = look('textRotate') * Math.PI / 180 + (isAlong ? upright : 0)
      if (!look('textAllowOverlap', false)) boxes.push(isAlong ? around(x, y, [-tall / 2, -tall / 2, tall, tall]) : around(x, y, box))
      parts.push(() => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle)
        Object.assign(ctx, { globalAlpha: alpha, font: type, letterSpacing: spacing, textBaseline: 'middle', textAlign: justify === 'auto' ? 'center' : justify, lineJoin: 'round', lineWidth: halo * 2, strokeStyle: colors[1], fillStyle: colors[0] })
        const from = box[0] + (ctx.textAlign === 'left' ? 0 : ctx.textAlign === 'right' ? wide : wide / 2)
        for (const draw of halo ? ['strokeText', 'fillText'] : ['fillText']) lines.forEach((line, index) => ctx[draw](line, from, box[1] + step * (index + 0.5)))
        ctx.restore()
      }, around(x, y, box))
    }
    // What would be over something else stays away, as on a phone.
    if (boxes.some(one => sizes.some(other => overlaps(one, other)))) return
    if (!look('iconIgnorePlacement', false) && !look('textIgnorePlacement', false)) for (let at = 1; at < parts.length; at += 2) sizes.push(parts[at])
    for (let at = 0; at < parts.length; at += 2) { parts[at](); own.drawn.push({ layer, feature, box: parts[at + 1] }) }
  }
  const around = (x, y, [left, top, width, height]) => [x + left, y + top, x + left + width, y + top + height]
  /** A picture that only says where there is something, in a colour. */
  function tinted(image, color) {
    image.tints ??= new Map()
    if (!image.tints.has(color)) { const { naturalWidth: width, naturalHeight: height } = image.picture, canvas = Object.assign(document.createElement('canvas'), { width, height }), c = canvas.getContext('2d'); c.drawImage(image.picture, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, width, height); image.tints.set(color, canvas) }
    return image.tints.get(color)
  }

  own.draw = (ctx, map) => {
    const zoom = zoomOut(map.zoom)
    sizes.length = own.drawn.length = 0
    for (const layer of own.layers) if (painters[layer.type] && isShown(layer, zoom)) { ctx.save(); painters[layer.type](ctx, map, layer, zoom); ctx.restore() }
  }
  /** The places in a box of the view, those on top first. */
  own.inside = (box, { layers, filter, isTap } = {}) => {
    const map = own.board, zoom = zoomOut(map.zoom), found = []
    for (const layer of own.layers.toReversed()) {
      if (!isShown(layer, zoom) || (layers?.length && !layers.includes(layer.id)) || !own.sources.has(layer.source)) continue
      if (layer.type === 'symbol') { for (const one of own.drawn.toReversed()) if (one.layer === layer && overlaps(one.box, box)) add(layer, one.feature); continue }
      const all = shownOf(layer, zoom)
      for (let at = all.length - 1; at >= 0; at--) if (isIn(layer, all[at], box, map, zoom)) add(layer, all[at])
    }
    function add(layer, feature) { if (passes(filter, { zoom, feature }) && !found.some(one => one.feature === feature && (isTap || one.layer === layer))) found.push({ feature, layer }) }
    return found
  }
  function isIn({ type, ...layer }, feature, [left, top, right, bottom], map, zoom) {
    const look = lookOf(layer, feature, zoom), lines = worldOf(feature)
    if (type === 'circle' || type === 'heatmap') {
      const radius = type === 'circle' ? look('circleRadius') + look('circleStrokeWidth') : look('heatmapRadius')
      return lines.some(([world]) => { const [x, y] = map.point(world); return Math.hypot(x - Math.min(Math.max(x, left), right), y - Math.min(Math.max(y, top), bottom)) <= radius })
    }
    if (isPoint(feature.geometry.type)) return false
    const isClosed = isArea(feature.geometry.type), room = type === 'line' ? look('lineWidth') / 2 : 0, box = [left - room, top - room, right + room, bottom + room], all = lines.map(one => map.path(one))
    if (all.some(points => points.some((one, index) => index && crosses(points[index - 1], one, box)))) return true
    if (type === 'line' || !isClosed) return false
    const [x, y] = [(left + right) / 2, (top + bottom) / 2]
    // In an area if a line from there to the side crosses its edges an odd number of times.
    return all.reduce((count, points) => count + points.filter(([a, b], index) => { const [c, d] = points[(index + 1) % points.length]; return b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a }).length, 0) % 2 === 1
  }
  return own
}

/** The corners of a part of the world around places: west, south, east and north. */
export const edgesOf = all => [Math.min(...all.map(one => one[0])), Math.min(...all.map(one => one[1])), Math.max(...all.map(one => one[0])), Math.max(...all.map(one => one[1]))]
/** What of a style written for the service can be shown here: what it has written in itself. */
export function readStyle(own, style, tilesOf) {
  const sources = Object.entries(style.sources ?? {}), name = word => word.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
  for (const [id, source] of sources) if (source.type === 'geojson' && typeof source.data === 'object') own.source(id, { features: featuresOf(source.data), cluster: source.cluster && { radius: source.clusterRadius, most: source.clusterMaxZoom, own: source.clusterProperties } })
  for (const [id, source] of sources) if (source.type === 'raster' && source.tiles?.length) own.source(id, { tiles: tilesOf(source) })
  // They are under what the app adds itself.
  const ids = []
  for (const layer of style.layers ?? []) {
    if (layer.type !== 'background' && !own.sources.has(layer.source)) continue
    // Under a map from a server, whose squares aren't here, the ground is ours.
    if (layer.type === 'background' && sources.some(([, one]) => one.type !== 'geojson')) continue
    own.layer({ index: ids.length, id: layer.id, type: layer.type, source: layer.source, filter: layer.filter, minZoom: layer.minzoom, maxZoom: layer.maxzoom, style: Object.fromEntries(Object.entries({ ...layer.layout, ...layer.paint }).map(([key, value]) => [name(key), value])) })
    ids.push(layer.id)
  }
  return () => { for (const id of ids) own.removeLayer(id); for (const [id] of sources) own.sources.delete(id) }
}
