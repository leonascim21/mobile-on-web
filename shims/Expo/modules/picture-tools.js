// The native halves of packages that change pictures: make them smaller, cut and turn them, and take one out of a film.
import { caches, disk, documents, endingOf, fromBase64, isFile, newName, pathOf, typeOf, uriOf } from '../native/system/disk'
import { measure } from '../native/system/photos'
import { picturesOf } from '../native/system/stills'
import { download, stop, upload } from '../native/system/transfer'
import { bytesOf, canvasOf, draw, filmOf, keep, open, openPicture, pen } from '../kit/canvas'
import { DeviceEventEmitter } from 'react-native'
import { provide } from '../react-native/NativeModules'
import { provideHybrids } from './nitro'

const coded = (code, message) => Object.assign(new Error(message ?? code), { code })

/** As UIImage is drawn into that size: its shape stays, unless it is stretched. */
async function resize(uri, width, height, format, quality, rotation, outputPath, mode = 'contain', onlyScaleDown = false) {
  const image = await openPicture(uri).catch(() => { throw coded('ERROR_IMAGE_RESIZER', 'Can’t retrieve the file from the path.') }), lies = Math.abs(Math.round((rotation || 0) / 90)) % 2
  const [wide, high] = lies ? [image.naturalHeight, image.naturalWidth] : [image.naturalWidth, image.naturalHeight], least = onlyScaleDown ? 1 : Infinity
  let to = [Math.min(width, wide * least), Math.min(height, high * least)]
  if (mode !== 'stretch') { const scale = Math.min(Math[mode === 'cover' ? 'max' : 'min'](width / wide, height / high), least); to = [Math.round(wide * scale), Math.round(high * scale)] }
  const { path, uri: made, name, size, width: w, height: h } = await keep(draw(image, ...lies ? to.reverse() : to, { rotation }), { folder: outputPath ? uriOf(/^\/var\//.test(outputPath) ? outputPath : `${pathOf(documents)}/${outputPath}`) : caches, format, quality: quality / 100 })
  return { path, uri: made, name, size, width: w, height: h, base64: '' }
}
const ImageResizer = {
  // The older package asks with a function at the end, and has the way to resize in an object.
  createResizedImage(uri, width, height, format, quality, ...rest) {
    const done = rest.at(-1)
    if (typeof done !== 'function') { const [mode, onlyScaleDown, rotation, outputPath] = rest; return resize(uri, width, height, format, quality, rotation, outputPath, mode, onlyScaleDown) }
    const [rotation, outputPath, , options] = rest
    resize(uri, width, height, format, quality, rotation, outputPath, options?.mode, options?.onlyScaleDown).then(made => done(null, made), error => done(error.message))
  },
}

const RNCImageEditor = {
  async cropImage(uri, { offset, size, displaySize, resizeMode = 'cover', quality = 0.9, format, includeBase64, headers }) {
    if (quality < 0 || quality > 1) throw coded('E_INVALID_QUALITY', 'quality must be a number between 0 and 1')
    const bytes = await bytesOf(uri, headers), image = await open(bytes)
    let from = { x: offset.x, y: offset.y, ...size }, to = [size.width, size.height]
    if (displaySize) {
      const scale = [displaySize.width / size.width, displaySize.height / size.height]
      if (resizeMode === 'contain') { const least = Math.min(...scale); to = [size.width * least, size.height * least] } else {
        to = [displaySize.width, displaySize.height]
        if (resizeMode === 'cover') { const most = Math.max(...scale), wide = to[0] / most, high = to[1] / most; from = { x: from.x + (size.width - wide) / 2, y: from.y + (size.height - high) / 2, width: wide, height: high } }
        if (resizeMode === 'center') { const canvas = canvasOf(...to), least = Math.min(1, ...scale); pen(canvas).drawImage(image, from.x, from.y, size.width, size.height, (to[0] - size.width * least) / 2, (to[1] - size.height * least) / 2, size.width * least, size.height * least); return cropped(canvas) }
      }
    }
    return cropped(draw(image, ...to, { from }))
    async function cropped(canvas) {
      const isPNG = format ? /png/i.test(format) : bytes[0] === 0x89, { path: _, ...made } = await keep(canvas, { folder: caches, format: isPNG ? 'png' : 'jpg', quality, base64: includeBase64, name: `ReactNative_cropped_image_${newName(isPNG ? 'png' : 'jpg')}` })
      return { ...made, path: made.uri }
    }
  },
}

/** A picture out of a film, or the first one that isn't black as iOS gives it. */
async function still(uri, seconds, { maxWidth, maxHeight, format = 'jpeg', quality = 0.9, folder = `${caches}thumbnails/`, name }) {
  const [{ canvas }] = await picturesOf(await filmOf(uri), [seconds], { maxWidth, maxHeight }).catch(error => { throw coded('thumbnail_error', error.message) })
  const { path, size, width, height, type } = await keep(canvas, { folder, format, quality, name })
  return { path, size, width, height, mime: type }
}
const CreateThumbnail = {
  async create({ url, timeStamp = 0, format = 'jpeg', maxWidth = 512, maxHeight = 512, cacheName }) {
    const ending = format === 'png' ? 'png' : 'jpeg', name = `thumb-${cacheName ? `${cacheName}.${ending}` : newName(ending)}`, folder = `${caches}thumbnails/`, old = pathOf(folder + name)
    if (cacheName && disk.isFile(old)) return { path: old, size: disk.size(old), mime: typeOf(old), ...await measure(folder + name) }
    return still(url, timeStamp / 1000, { maxWidth, maxHeight, format: ending, name, folder })
  },
}

/** What a server's file is copied to before it is worked on. */
async function local(uri, { name, tell } = {}) {
  if (!/^https?:/.test(uri)) return uri
  const { path } = await download(uri, response => { const type = response.headers.get('content-type'), at = `${pathOf(caches)}/${newName(endingOf(type) === 'bin' ? new URL(uri).pathname.split('.').pop() : endingOf(type))}`; return at }, { name, tell: (size, all) => { if (all > 0) tell?.(size / all) } })
  return uriOf(path)
}
/** Films and sounds are as they were: a browser can't make them smaller in a moment. */
async function copied(uri, ending, tell, downloaded, name) {
  const from = await local(uri, { name, tell: downloaded }), bytes = await bytesOf(from), path = `${pathOf(caches)}/${newName(isFile(from) && /\.(\w{2,4})$/.exec(from)?.[1] || ending)}`
  for (const part of [0.25, 0.5, 0.75, 1]) { await new Promise(done => setTimeout(done, 120)); tell?.(part) }
  disk.write(path, bytes)
  return uriOf(path)
}
async function compressPicture(value, options = {}, downloaded) {
  const { input, maxWidth = 1280, maxHeight = 1280, quality = 0.8, output = 'jpg', returnableOutputType = 'uri' } = options, image = input === 'base64' ? await open(fromBase64(value)) : await openPicture(await local(value, { tell: downloaded }))
  const { naturalWidth: wide, naturalHeight: high } = image, scale = Math.min(1, maxWidth / wide, maxHeight / high), made = await keep(draw(image, wide * scale, high * scale), { format: output, quality, base64: returnableOutputType === 'base64' })
  return made.base64 ?? made.uri
}
async function sizeOf(path) { return isFile(path) || disk.isFile(pathOf(path)) ? disk.size(pathOf(path)) : (await bytesOf(path)).length }
const pictureDetails = async path => { const { naturalWidth, naturalHeight } = await openPicture(path); return { PixelWidth: naturalWidth, PixelHeight: naturalHeight, Orientation: 1, size: await sizeOf(path), extension: pathOf(path).split('.').pop() } }
const filmDetails = async path => { const { width, height, duration } = await measure(await filmOf(path), 'video'); return { width, height, duration, size: await sizeOf(path), extension: pathOf(path).split('.').pop() } }
const sent = async (file, { url, method = 'POST', uuid, ...options }, tell) => { const { mimeType: _, ...answer } = await upload(url, pathOf(file), { ...options, httpMethod: method, name: uuid, tell }); return answer }
const shared = {
  generateFilePath: async ending => `${pathOf(caches)}/${newName(ending)}`, getRealPath: async path => local(path), getFileSize: async path => String(await sizeOf(path)), getImageMetaData: pictureDetails, getVideoMetaData: filmDetails,
  createVideoThumbnail: (uri, { quality } = {}) => still(uri, 0, { quality }), clearCache: async folder => { const path = `${pathOf(caches)}/${folder ?? 'thumbnails'}`; if (disk.isFolder(path)) disk.remove(path); return 'done' },
  cancelCompression() {}, cancelUpload(name) { stop(name) }, activateBackgroundTask: async () => 'background', deactivateBackgroundTask: async () => null, compress_audio: uri => copied(uri, 'm4a'),
}
provideHybrids({
  Compressor: () => ({
    ...shared, image_compress: (path, options, downloaded) => compressPicture(path, options, downloaded), compress: (uri, options, tell, downloaded) => copied(uri, 'mp4', tell, downloaded, options?.uuid), upload: sent,
    async download(uri, options, tell) { return local(uri, { name: options?.uuid, tell }) },
  }),
})
// Before version 2 the package hears how far something is by events.
const tells = (event, uuid, of = progress => ({ progress })) => (...told) => DeviceEventEmitter.emit(event, { uuid, data: of(...told) })
const Compressor = {
  ...shared, image_compress: (path, options) => compressPicture(path, options, tells('downloadProgress', options?.uuid)), compress: (uri, options) => copied(uri, 'mp4', tells('videoCompressProgress', options?.uuid), tells('downloadProgress', options?.uuid), options?.uuid),
  upload: (file, options) => sent(file, options, tells('uploadProgress', options.uuid, (written, total) => ({ written, total }))), download: (uri, options) => local(uri, { name: options?.uuid, tell: tells('downloadProgress', options?.uuid) }),
}
provide({ ImageResizer, RNCImageEditor, CreateThumbnail, Compressor })
