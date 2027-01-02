import { getAssetByID } from 'real:react-native-web/dist/modules/AssetRegistry'
import { files, pictures } from '../../bundle'
import { scheme } from '../../phone'

/** Whether a picture of the app is another one in the dark. Without any, nothing has to watch for it. */
export const canDarken = Object.values(pictures).some(one => one.length > 1)

/** Where something is that the app's native half has: a picture of an asset catalog by its name, or a file. Nothing if there is none. */
export function inBundle(name) {
  const own = Object.hasOwn(pictures, name) && pictures[name]
  if (own) return own[1] && scheme() === 'dark' ? own[1] : own[0]
  const [, stem, kind = '.png'] = /^(?:\.\/)?(.+?)(\.\w+)?$/.exec(name) ?? []
  for (const one of [name, `${stem}@3x${kind}`, `${stem}@2x${kind}`, `${stem}${kind}`]) if (Object.hasOwn(files, one)) return files[one]
  // A name can have an ending that the one in the catalog doesn't.
  return stem !== name && Object.hasOwn(pictures, stem) ? inBundle(stem) : undefined
}
/** Where a file or a folder of the app is in the demo, by its name in the app or its whole path there. Nothing if there is none. */
export function placeInApp(address) {
  const name = decodeURIComponentSafely(address.replace(/^(?:file:\/\/)?(?:\/private)?\/var\/containers\/Bundle\/Application\/(?:[^/]+\/)?App\.app(?:\/|$)/, '').replace(/^(?:\.\/)+|[?#].*$/g, ''))
  if (Object.hasOwn(files, name)) return files[name]
  const folder = name.replace(/([^/])$/, '$1/'), one = Object.keys(files).find(file => file.startsWith(folder))
  return one && `${files[one].split('/').slice(0, -one.slice(folder.length).split('/').length).join('/')}/`
}
/** The address of something, where a name without `https:` or the like is for what is in the app. */
const placed = uri => (/^(?:[a-z][\w+.-]*:|\/)/i.test(uri) ? uri : inBundle(uri) ?? uri)

/** The address and the size in points of a picture: what `require` gives, an object with a `uri`, or only an address. */
export function resolve(source) {
  if (typeof source === 'number') {
    const asset = getAssetByID(source)
    if (!asset) return
    const { scales, httpServerLocation, name, type, width, height } = asset, scale = scales.find(one => one >= 3) ?? scales[scales.length - 1]
    return { uri: `${httpServerLocation}/${name}${scale === 1 ? '' : `@${scale}x`}.${type}`, width, height, scale }
  }
  if (typeof source === 'string') return { uri: placed(source), scale: 1 }
  if (source?.default !== undefined && source.uri === undefined) return resolve(source.default)
  if (!source || typeof source.uri !== 'string' || !source.uri) return
  // Drawings in an address can have letters that it can't.
  const { uri, width, height, scale = 1 } = source, [, start, drawing] = /^(data:image\/svg\+xml;utf8,)(.*)$/s.exec(uri) ?? []
  return { uri: drawing === undefined ? placed(uri) : start + encodeURIComponent(decodeURIComponentSafely(drawing)), width, height, scale }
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
