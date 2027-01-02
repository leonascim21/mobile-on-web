// The native half of react-native-nitro-image: pictures as objects, which are canvases here.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { fromThumbhash, toThumbhash } from '../kit/hashes'
import { bytesOf, canvasOf, draw, keep, onWhite, open, pen } from '../kit/canvas'
import { fromBase64, pathOf, temporary, toBase64, uriOf } from '../native/system/disk'
import { Icon, symbolSize } from '../symbols'
import { provideViews } from '../react-native/NativeModules'
import { provideHybrids } from './nitro'

const types = { jpg: 'image/jpeg', png: 'image/png' }, sizeIn = ({ width, height }) => [width, height]
const order = { ARGB: [1, 2, 3, 0], BGRA: [2, 1, 0, 3], ABGR: [3, 2, 1, 0], RGBA: [0, 1, 2, 3], XRGB: [1, 2, 3], BGRX: [2, 1, 0], XBGR: [3, 2, 1], RGBX: [0, 1, 2], RGB: [0, 1, 2], BGR: [2, 1, 0] }
const pixelsOf = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
/** Everything that gives a picture is there twice: at once, and as a promise. */
const both = members => Object.fromEntries(Object.entries(members).flatMap(([name, run]) => [[name, run], [`${name}Async`, async function later(...told) { return run.apply(this, told) }]]))

class Picture {
  __type = 'Image'
  constructor(canvas) { this.canvas = canvas }
  get width() { return this.canvas.width }
  get height() { return this.canvas.height }
  equals(other) { return other === this }
  dispose() {}
  toString() { return `[HybridObject Image ${this.width}x${this.height}]` }
  toJSON() { return { width: this.width, height: this.height } }
  async saveToFileAsync(path, format, quality = 100) { const uri = uriOf(pathOf(path)), at = uri.lastIndexOf('/'); known(format); await keep(draw(this.canvas, this.width, this.height), { folder: uri.slice(0, at), name: decodeURIComponent(uri.slice(at + 1)), format, quality: quality / 100 }) }
  async saveToTemporaryFileAsync(format, quality = 100) { known(format); return (await keep(draw(this.canvas, this.width, this.height), { folder: temporary, format, quality: quality / 100 })).path }
}
function known(format) { if (!types[format]) throw new Error(`A browser can’t write a picture as ${format}.`) }
Object.assign(Picture.prototype, both({
  toRawPixelData() { return { buffer: pixelsOf(this.canvas).data.buffer, width: this.width, height: this.height, pixelFormat: 'RGBA' } },
  toEncodedImageData(format, quality = 100) { known(format); const from = draw(this.canvas, this.width, this.height); return { buffer: fromBase64((format === 'jpg' ? onWhite(from) : from).toDataURL(types[format], quality / 100)).buffer, width: this.width, height: this.height, imageFormat: format } },
  resize(width, height) { return new Picture(draw(this.canvas, width, height)) },
  rotate(degrees) {
    const angle = degrees * Math.PI / 180, [w, h] = sizeIn(this), [sin, cos] = [Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))], canvas = canvasOf(w * cos + h * sin, w * sin + h * cos), c = pen(canvas)
    c.translate(canvas.width / 2, canvas.height / 2)
    c.rotate(angle)
    c.drawImage(this.canvas, -w / 2, -h / 2)
    return new Picture(canvas)
  },
  crop(startX, startY, endX, endY) { const [width, height] = [endX - startX, endY - startY]; if (!(width > 0 && height > 0)) throw new Error('The part to cut out has no size.'); return new Picture(draw(this.canvas, width, height, { from: { x: startX, y: startY, width, height } })) },
  mirrorHorizontally() { const canvas = canvasOf(this.width, this.height), c = pen(canvas); c.scale(-1, 1); c.drawImage(this.canvas, -this.width, 0); return new Picture(canvas) },
  renderInto(image, x, y, width, height) { const canvas = draw(this.canvas, this.width, this.height), c = pen(canvas); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(image.canvas, x, y, width, height); return new Picture(canvas) },
  toThumbHash() { const scale = Math.min(1, 100 / Math.max(this.width, this.height)), small = draw(this.canvas, this.width * scale, this.height * scale); return toThumbhash(pixelsOf(small).data, small.width, small.height).buffer },
}))

const decode = async bytes => { const image = await open(bytes); return new Picture(draw(image, image.naturalWidth, image.naturalHeight)) }
const load = async address => decode(await bytesOf(address)), isPath = name => (/^\/(?:private|var)\//.test(name) ? uriOf(name) : name)
function raw({ buffer, width, height, pixelFormat }) {
  const places = order[pixelFormat]
  if (!places) throw new Error(`Pixels in the format ${pixelFormat} can’t be read.`)
  const from = new Uint8Array(buffer), step = pixelFormat.length, data = new ImageData(width, height), canvas = canvasOf(width, height)
  for (let at = 0; at < width * height; at++) for (let part = 0; part < 4; part++) data.data[at * 4 + part] = places[part] === undefined ? 255 : from[at * step + places[part]]
  canvas.getContext('2d').putImageData(data, 0, 0)
  return new Picture(canvas)
}
function thumb(hash) { const { width, height, pixels } = fromThumbhash(new Uint8Array(hash)), canvas = canvasOf(width, height); canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0); return new Picture(canvas) }
function symbol(name) { const { width, height } = symbolSize(name); return Object.assign(new Picture(canvasOf(width, height)), { symbol: name }) }
const blank = (width, height, _, fill) => { const canvas = canvasOf(width, height), c = canvas.getContext('2d'), part = value => Math.round((value ?? 0) * 255); if (fill) { c.fillStyle = `rgba(${part(fill.r)},${part(fill.g)},${part(fill.b)},${fill.a ?? 1})`; c.fillRect(0, 0, canvas.width, canvas.height) } return new Picture(canvas) }
const atOnce = name => () => { throw new Error(`A browser can’t read a picture at once. Use ${name}Async instead.`) }

const loader = (run, more) => { let made; return { __type: 'ImageLoader', loadImage: () => (made ??= run()), requestImage() {}, dropImage() {}, equals(other) { return other === this }, dispose() {}, ...more } }
const webImage = url => load(url)
provideHybrids({
  ImageFactory: () => ({
    ...both({ createBlankImage: blank, loadFromRawPixelData: raw, loadFromThumbHash: thumb }), loadFromSymbol: symbol,
    loadFromFile: atOnce('loadFromFile'), loadFromFileAsync: path => load(isPath(path)), loadFromResources: atOnce('loadFromResources'), loadFromResourcesAsync: load, loadFromEncodedImageData: atOnce('loadFromEncodedImageData'), loadFromEncodedImageDataAsync: ({ buffer }) => decode(new Uint8Array(buffer)),
  }),
  ImageLoaderFactory: () => ({
    createFileImageLoader: path => loader(() => load(isPath(path))), createResourceImageLoader: name => loader(() => load(name)), createSymbolImageLoader: name => loader(async () => symbol(name)),
    createRawPixelDataImageLoader: data => loader(async () => raw(data)), createEncodedImageDataImageLoader: ({ buffer }) => loader(() => decode(new Uint8Array(buffer))),
  }),
  ImageUtils: () => ({ supportsHeicLoading: false, supportsHeicWriting: false, thumbHashToBase64String: hash => toBase64(new Uint8Array(hash)), thumbhashFromBase64String: text => fromBase64(text).buffer }),
  WebImageFactory: () => ({ createWebImageLoader: url => loader(() => webImage(url)), loadFromURLAsync: webImage, preload(url) { webImage(url).catch(() => {}) } }),
})

const NitroImageView = forwardRef(function NitroImageView({ image, resizeMode = 'cover', recyclingKey, hybridRef: _, style, ...props }, ref) {
  const canvas = useRef(null), [shown, show] = useState()
  useEffect(() => {
    let isHere = true
    if (!image?.loadImage) show(image)
    else { show(); image.loadImage().then(made => { if (isHere) show(made) }, error => console.warn(`[NitroImage] ${error.message}`)) }
    return () => { isHere = false }
  }, [image, recyclingKey])
  useEffect(() => { if (shown && !shown.symbol) { Object.assign(canvas.current, { width: shown.width, height: shown.height }); canvas.current.getContext('2d').drawImage(shown.canvas, 0, 0) } }, [shown])
  const own = resizeMode === 'center' && shown ? { width: shown.width, height: shown.height, inset: 'auto', left: '50%', top: '50%', translate: '-50% -50%' } : { width: '100%', height: '100%', inset: 0 }
  return <View {...props} ref={ref} style={[{ overflow: 'hidden' }, style]}>{shown?.symbol ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><Icon name={shown.symbol} /></div> : <canvas ref={canvas} style={{ position: 'absolute', objectFit: { stretch: 'fill', center: 'none' }[resizeMode] ?? resizeMode, ...own }} />}</View>
})
provideViews({ NitroImageView })
