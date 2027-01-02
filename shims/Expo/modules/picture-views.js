// The native halves of packages that show pictures from the web with a blurred one first: @candlefinance/faster-image, react-native-turbo-image and react-native-blurhash.
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { fromBlurhash, fromThumbhash, isBlurhash, toBlurhash } from '../kit/hashes'
import { canvasOf, draw, openPicture } from '../kit/canvas'
import { fromBase64 } from '../native/system/disk'
import { Spinner } from '../kit/controls'
import { cssColor } from '../kit/style'
import { resolve } from '../react-native/inside/pictures'
import { tint as tinted } from '../react-native/inside/tint'
import { provide, provideViews } from '../react-native/NativeModules'

const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }, drawn = new Map()
function picture({ pixels, width, height }) {
  const canvas = canvasOf(width, height)
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0)
  return canvas.toDataURL()
}
/** The address of what a hash looks like, or nothing if it isn't one. */
function hashed({ blurhash, thumbhash, width = 32, height = 32, punch = 1 }) {
  const key = JSON.stringify([blurhash, thumbhash, width, height, punch])
  if (!drawn.has(key)) {
    let made
    try { made = thumbhash ? picture(fromThumbhash(fromBase64(thumbhash))) : isBlurhash(blurhash) ? picture({ pixels: fromBlurhash(blurhash, width, height, punch), width, height }) : undefined } catch { /* Not a hash, then nothing shows. */ }
    drawn.set(key, made)
  }
  return drawn.get(key)
}

const tones = new Map()
/** How light each place is, in this colour. */
function inTone(color) {
  if (!tones.has(color)) {
    const id = `tone-${tones.size}`, [red, green, blue] = [16, 8, 0].map(by => (color >>> by & 255) / 255)
    document.body.insertAdjacentHTML('beforeend', `<svg aria-hidden="true" style="position:absolute;width:0;height:0;visibility:hidden"><filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix values="${[red, green, blue].map(one => [0.2126, 0.7152, 0.0722].map(part => part * one).join(' ') + ' 0 0').join(' ')} 0 0 0 1 0"/></filter></svg>`)
    tones.set(color, `url(#${id})`)
  }
  return tones.get(color)
}

const fits = { contain: 'contain', cover: 'cover', fill: 'fill', stretch: 'fill' }
/** How an `img` lies in its place: one that isn't fitted keeps its size, at a side or a corner. */
const placed = mode => (fits[mode] ? { objectFit: fits[mode] } : { objectFit: 'none', objectPosition: [/left/i.test(mode) ? 'left' : /right/i.test(mode) ? 'right' : 'center', /top/i.test(mode) ? 'top' : /bottom/i.test(mode) ? 'bottom' : 'center'].join(' ') })

function Picture({ uri, mode, before, failed, fade = 0, spinner, filter, radius, onStart, onDone, onFail, onEnd, style, ...props }) {
  const [state, set] = useState('loading'), told = useRef()
  useEffect(() => {
    set('loading')
    if (uri) return onStart?.()
    set('failed')
    onFail?.('The address of the picture is missing')
  }, [uri])
  const other = state === 'failed' ? failed ?? undefined : before, look = { ...fill, ...placed(mode) }
  return (
    <View {...props} style={[{ overflow: 'hidden' }, style]}>
      <div style={{ ...fill, ...radius, overflow: 'hidden' }}>
        {other && <img src={other} alt="" style={{ ...look, ...state !== 'failed' && { objectFit: 'cover' } }} />}
        {uri && state !== 'failed' && <img ref={told} key={uri} src={uri} alt="" draggable={false} style={{ ...look, filter, opacity: state === 'shown' ? 1 : 0, transition: fade ? `opacity ${fade}ms ease-in-out` : undefined }}
          onLoad={({ target }) => { set('shown'); onDone?.(target); onEnd?.(true) }} onError={() => { set('failed'); onFail?.(`Could not load ${uri}`); onEnd?.(false) }} />}
        {spinner && state === 'loading' && <div style={{ ...fill, display: 'grid', placeItems: 'center' }}><Spinner {...spinner} /></div>}
      </div>
    </View>
  )
}
const address = uri => resolve({ uri })?.uri, sizeOf = (image, source) => ({ width: image.naturalWidth, height: image.naturalHeight, source })

function FasterImageView({ source = {}, onError, onSuccess, ...props }) {
  const { url, blurhash, thumbhash, base64Placeholder, resizeMode = 'cover', failureImage, grayscale, transitionDuration = 0.75, showActivityIndicator, activityColor, borderRadius, ...corners } = source, encoded = text => text && (/^data:/.test(text) ? text : `data:image/png;base64,${text}`)
  const radius = Object.fromEntries([['borderRadius', borderRadius], ...['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].map(name => [name, corners[name]])].filter(([, value]) => value !== undefined))
  const before = encoded(base64Placeholder) ?? hashed({ blurhash, thumbhash })
  return <Picture {...props} uri={url && address(url)} mode={resizeMode} before={before} failed={failureImage ? /^(?:https?|file):/.test(failureImage) ? address(failureImage) : encoded(failureImage) : before} fade={transitionDuration * 1000} radius={radius} filter={grayscale ? `grayscale(${grayscale})` : undefined}
    spinner={showActivityIndicator && { color: cssColor(activityColor) }} onDone={image => onSuccess?.({ nativeEvent: sizeOf(image, url) })} onFail={error => onError?.({ nativeEvent: { error } })} />
}

function TurboImageView({ source = {}, resizeMode, placeholder, showPlaceholderOnFailure, indicator, fadeDuration = 300, blur, monochrome, tint, onStart, onProgress, onSuccess, onFailure, onCompletion, ...props }) {
  const before = placeholder && (placeholder.memoryCacheKey ? address(placeholder.memoryCacheKey) : hashed(placeholder))
  const filter = [tint != null && tinted(cssColor(tint)), monochrome != null && inTone(monochrome), blur > 0 && `blur(${blur}px)`].filter(Boolean).join(' ') || undefined
  return <Picture {...props} uri={source.uri && address(source.uri)} mode={resizeMode} before={before} failed={showPlaceholderOnFailure ? before : undefined} fade={fadeDuration} filter={filter} spinner={indicator && { large: indicator.style === 'large', color: cssColor(indicator.color) }}
    onStart={() => onStart?.({ nativeEvent: { state: 'running' } })} onDone={image => { onProgress?.({ nativeEvent: { completed: 1, total: 1 } }); onSuccess?.({ nativeEvent: sizeOf(image, source.uri) }) }} onFail={error => onFailure?.({ nativeEvent: { error } })} onEnd={() => onCompletion?.({ nativeEvent: { state: 'completed' } })} />
}

function BlurhashView({ blurhash, decodeWidth = 32, decodeHeight = 32, decodePunch = 1, decodeAsync: _, resizeMode = 'cover', onLoadStart, onLoadEnd, onLoadError, style, ...props }) {
  const uri = hashed({ blurhash, width: decodeWidth, height: decodeHeight, punch: decodePunch })
  useEffect(() => { onLoadStart?.({ nativeEvent: {} }); if (uri) onLoadEnd?.({ nativeEvent: {} }); else onLoadError?.({ nativeEvent: { message: 'The provided Blurhash string is invalid.' } }) }, [uri])
  return <View {...props} style={[{ overflow: 'hidden' }, style]}>{uri && <img src={uri} alt="" style={{ ...fill, ...placed(resizeMode) }} />}</View>
}

const prefetch = async list => { await Promise.allSettled(list.map(one => openPicture(one?.uri ?? one, one?.headers))); return true }, nothing = async () => true
const blurhash = {
  async createBlurhashFromImage(uri, wide, high) {
    if (!(wide >= 1 && wide <= 9 && high >= 1 && high <= 9)) throw Object.assign(new Error('Blurhash must have between 1 and 9 components'), { code: 'INVALID_COMPONENTS' })
    const image = await openPicture(uri), scale = Math.min(1, 64 / Math.max(image.naturalWidth, image.naturalHeight)), canvas = draw(image, image.naturalWidth * scale, image.naturalHeight * scale)
    return toBlurhash(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, wide, high)
  },
  clearCosineCache() {},
}
provide({ FasterImageViewManager: { prefetch, clearCache: nothing }, TurboImageViewManager: { prefetch, dispose: nothing, clearMemoryCache: nothing, clearDiskCache: nothing }, BlurhashModule: blurhash, BlurhashView: blurhash })
provideViews({ FasterImageView, TurboImageView, BlurhashView })
