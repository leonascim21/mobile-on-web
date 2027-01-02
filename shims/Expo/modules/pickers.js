// Choosing photos and files: react-native-image-picker, react-native-image-crop-picker, react-native-document-picker and its followers.
import { provide } from '../react-native/NativeModules'
import { addBlob, caches, disk, documents, endingOf, load, newName, pathOf, temporary, toBase64, typeOf, uriOf } from '../native/system/disk'
import { download, isOf, pickFiles, preview } from '../native/system/files'
import { again, compress, cut, loadImage, pickPhotos, takePhoto } from '../native/system/pick'

const failure = (code, message) => Object.assign(new Error(message), { code })
const nameOf = uri => pathOf(uri).split('/').pop()
const sizeOf = uri => disk.size(pathOf(uri))

/** The same picture, no larger than that. */
async function fitInto(asset, width, height, quality) {
  const by = Math.min(1, (width || Infinity) / asset.width, (height || Infinity) / asset.height)
  if (by === 1) return quality < 1 ? compress(asset, quality) : asset
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(asset.width * by), height: Math.round(asset.height * by) })
  canvas.getContext('2d').drawImage(await loadImage(asset.uri), 0, 0, canvas.width, canvas.height)
  return again(asset, canvas, quality)
}

// react-native-image-picker
const kinds = type => ({ images: type !== 'video', videos: type !== 'photo' })
async function answer(choose, options, done) {
  try {
    const assets = []
    for (let one of await choose()) {
      const isPicture = one.type === 'image'
      if (isPicture) one = await fitInto(one, options.maxWidth, options.maxHeight, options.quality)
      const about = { uri: one.uri, fileName: nameOf(one.uri), type: one.mimeType === 'image/jpeg' ? 'image/jpg' : one.mimeType, width: one.width, height: one.height, fileSize: sizeOf(one.uri) }
      if (!isPicture) about.duration = one.duration / 1000
      if (isPicture && options.includeBase64) about.base64 = toBase64(disk.read(pathOf(one.uri)))
      if (options.includeExtra) Object.assign(about, { id: one.assetId ?? undefined, timestamp: new Date().toISOString().replace('Z', '+0000') })
      assets.push(about)
    }
    done(assets.length ? { assets } : { didCancel: true })
  } catch (error) { done({ errorCode: 'others', errorMessage: error.message }) }
}
provide({
  ImagePicker: {
    launchImageLibrary: (options, done) => answer(() => pickPhotos({ ...kinds(options.mediaType), limit: options.selectionLimit ?? 1 }), options, done),
    launchCamera: (options, done) => answer(() => takePhoto({ ...kinds(options.mediaType), front: options.cameraType === 'front', seconds: options.durationLimit || undefined }), options, done),
  },
})

// react-native-image-crop-picker
const cancelled = () => failure('E_PICKER_CANCELLED', 'User cancelled image selection')
const isCropped = ({ width, height }) => width > 0 && height > 0
async function crop(one, { cropping, width, height, cropperCircleOverlay, compressImageQuality = 0.8 }) {
  const size = isCropped({ width, height }) ? { width, height } : undefined
  const part = cropping && await cut(one, { round: cropperCircleOverlay, quality: compressImageQuality, ratio: size ? width / height : 1, size })
  if (cropping && !part) throw cancelled()
  return part || one
}
function describe({ uri, width, height, mimeType, type, duration, fileName, assetId, cutAt }, { includeBase64, includeExif }) {
  const now = `${Math.round(Date.now() / 1000)}`, path = pathOf(uri)
  return {
    path: `/private${path}`, sourceURL: uri, localIdentifier: assetId ?? null, filename: fileName ?? nameOf(uri), width, height, mime: mimeType, size: disk.size(path), creationDate: now, modificationDate: now, exif: includeExif ? { PixelXDimension: width, PixelYDimension: height, Orientation: 1 } : null,
    data: includeBase64 && type !== 'video' ? toBase64(disk.read(path)) : null, cropRect: cutAt ? { x: Math.round(cutAt.x), y: Math.round(cutAt.y), width: Math.round(cutAt.width), height: Math.round(cutAt.height) } : null, ...type === 'video' && { duration: Math.round(duration) },
  }
}
const finish = async (one, options) => describe(one.type === 'video' ? one : await fitInto(await crop(one, options), options.compressImageMaxWidth, options.compressImageMaxHeight, 1), options)
const cropPicker = {
  async openPicker(options) {
    const found = await pickPhotos({ ...kinds(options.mediaType), limit: options.multiple ? options.maxFiles ?? 5 : 1 }), all = []
    if (!found.length) throw cancelled()
    for (const one of found) all.push(await finish(one, options.multiple ? { ...options, cropping: false } : options))
    return options.multiple ? all : all[0]
  },
  async openCamera(options) {
    const [one] = await takePhoto({ ...kinds(options.mediaType ?? 'photo'), front: options.useFrontCamera })
    if (!one) throw cancelled()
    return finish(one, options)
  },
  async openCropper(options) {
    if (!options.path) throw failure('E_CROPPER_IMAGE_NOT_FOUND', 'Cannot find image at path')
    const { bytes, type } = await load(options.path).catch(() => { throw failure('E_CROPPER_IMAGE_NOT_FOUND', 'Cannot find image at path') }), mimeType = type?.split(';')[0] ?? 'image/jpeg'
    const uri = await addBlob(temporary, new Blob([bytes], { type: mimeType }), newName(endingOf(mimeType))), image = await loadImage(uri)
    return finish({ uri, type: 'image', mimeType, width: image.naturalWidth, height: image.naturalHeight }, { ...options, cropping: true })
  },
  clean: async () => {}, cleanSingle: async path => { if (!path) throw failure('E_ERROR_WHILE_CLEANING_FILES', 'Cannot cleanup empty path'); disk.remove(pathOf(path)) },
}
// It had the other name before version 0.50.
provide({ RNCImageCropPicker: cropPicker, ImageCropPicker: cropPicker })

// react-native-document-picker, @react-native-documents/picker and /viewer
const apple = { 'application/pdf': 'com.adobe.pdf', 'image/jpeg': 'public.jpeg', 'image/png': 'public.png', 'text/plain': 'public.plain-text', 'text/csv': 'public.comma-separated-values-text', 'application/json': 'public.json' }
function copyInto(folder, uri, name) {
  const to = pathOf(folder) + `/${name}`
  disk.copy(pathOf(uri), to)
  return uriOf(to)
}
provide({
  RNDocumentPicker: {
    async pick({ type = [], allowMultiSelection, allowVirtualFiles, copyTo, requestLongTermAccess }) {
      if (type.includes('public.folder')) return [{ uri: uriOf(pathOf(documents)) }]
      const files = await pickFiles({ types: type, multiple: allowMultiSelection })
      // Only the newer package asks about virtual files.
      if (!files.length) throw failure(allowVirtualFiles === undefined ? 'DOCUMENT_PICKER_CANCELED' : 'OPERATION_CANCELED', 'user canceled the document picker')
      return Promise.all(files.map(async file => {
        const folder = `${temporary}Inbox/${newName('').slice(0, -1)}/`
        disk.makeFolder(pathOf(folder), { all: true })
        const uri = await addBlob(folder, file, file.name), mime = file.type || typeOf(file.name)
        return {
          uri, name: file.name, error: null, type: mime, nativeType: apple[mime] ?? 'public.data', size: file.size, isVirtual: false, convertibleToMimeTypes: null, hasRequestedType: isOf(type, mime), fileCopyUri: copyTo ? copyInto(copyTo === 'documentDirectory' ? documents : caches, uri, file.name) : null,
          ...requestLongTermAccess && { bookmarkStatus: 'success', bookmark: btoa(uri) },
        }
      }))
    },
    pickDirectory: async options => ({ uri: uriOf(pathOf(documents)), ...options?.requestLongTermAccess && { bookmarkStatus: 'success', bookmark: btoa(documents) } }),
    // The visitor gets the files themselves.
    writeDocuments: async ({ sourceUris, fileName }) => sourceUris.map(uri => { download(uri, fileName); return { uri, name: fileName ?? nameOf(uri), error: null } }),
    keepLocalCopy: async ({ files, destination }) => files.map(({ uri, fileName }) => {
      try { return { status: 'success', sourceUri: uri, localUri: copyInto(destination === 'documentDirectory' ? documents : caches, uri, fileName) } } catch (error) { return { status: 'error', sourceUri: uri, copyError: error.message } }
    }),
    isKnownType: (kind, value) => {
      const [mime, type] = Object.entries(apple).find(([mime, type]) => value === (kind === 'mimeType' ? mime : kind === 'extension' ? endingOf(mime) : type)) ?? []
      return { isKnown: !!mime, UTType: type ?? null, mimeType: mime ?? null, preferredFilenameExtension: mime ? endingOf(mime) : null }
    },
    releaseSecureAccess: async () => null, releaseLongTermAccess: async uris => uris.map(uri => ({ uri, status: 'success' })), getConstants: () => ({}),
  },
  RNDocumentViewer: {
    async viewDocument(from, permissions, mime, title) {
      const uri = /^\w+:/.test(from) ? from : atob(from)
      if (!disk.isFile(pathOf(uri))) throw failure('UNABLE_TO_OPEN_FILE_TYPE', `The file can’t be opened: ${uri}`)
      preview(uri, title ?? nameOf(uri))
      return null
    },
  },
})
