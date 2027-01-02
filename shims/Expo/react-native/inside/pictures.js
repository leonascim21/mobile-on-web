import { getAssetByID } from 'real:react-native-web/dist/modules/AssetRegistry'

/** The address and the size in points of a picture: what `require` gives, an object with a `uri`, or only an address. */
export function resolve(source) {
  if (typeof source === 'number') {
    const asset = getAssetByID(source)
    if (!asset) return
    const { scales, httpServerLocation, name, type, width, height } = asset, scale = scales.find(one => one >= 3) ?? scales[scales.length - 1]
    return { uri: `${httpServerLocation}/${name}${scale === 1 ? '' : `@${scale}x`}.${type}`, width, height, scale }
  }
  if (typeof source === 'string') return { uri: source, scale: 1 }
  if (source?.default !== undefined && source.uri === undefined) return resolve(source.default)
  if (!source || typeof source.uri !== 'string' || !source.uri) return
  // Drawings in an address can have letters that it can't.
  const { uri, width, height, scale = 1 } = source, [, start, drawing] = /^(data:image\/svg\+xml;utf8,)(.*)$/s.exec(uri) ?? []
  return { uri: drawing === undefined ? uri : start + encodeURIComponent(decodeURIComponentSafely(drawing)), width, height, scale }
}
const decodeURIComponentSafely = text => { try { return decodeURIComponent(text) } catch { return text } }

/** The one of several sizes of a picture that fits a view best, which is this large in pixels. */
export function best(sources, width, height) {
  const wanted = width * height
  let found, closest = Infinity
  for (const one of sources) {
    const scale = one.scale ?? 1, size = (one.width ?? 0) * (one.height ?? 0) * scale * scale, off = size && wanted ? Math.abs(Math.log(size / wanted)) : Infinity
    if (!found || off < closest) { found = one; closest = off }
  }
  return found
}

/** `a.png 1x, b.png 2x` as sources. */
export const fromSet = (srcSet, size) => srcSet.split(',').map(one => one.trim().split(/\s+/)).filter(([uri, scale]) => uri && /^(?:[\d.]+x)?$/.test(scale ?? '')).map(([uri, scale]) => ({ uri, scale: parseFloat(scale) || 1, ...size }))
