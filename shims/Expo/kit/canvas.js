// Pictures as something to draw on: opened from wherever they are, turned, cut, and kept as files of the phone.
import { caches, disk, isFile, lend, load, newName, pathOf, toBase64, uriOf } from '../native/system/disk'
import { photos, fileOf, toFile } from '../native/system/photos'

export const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) })
export const pen = canvas => Object.assign(canvas.getContext('2d'), { imageSmoothingQuality: 'high' })

/** What a picture's address has, as bytes. Throws if nothing is there. */
export async function bytesOf(uri, headers) {
  if (/^ph:|^assets-library:/.test(uri)) {
    const photo = photos().find(one => uri.includes(one.id.split('/')[0]))
    if (!photo) throw new Error(`There is no photo ${uri}`)
    uri = await fileOf(photo)
  }
  if (isFile(uri) || disk.isFile(pathOf(uri))) return disk.read(pathOf(uri))
  if (isFile(uri) || uri.startsWith('/') && !uri.startsWith(new URL('.', document.baseURI).pathname)) throw new Error(`There is no file ${uri}`)
  const { bytes, status } = await load(new URL(uri, document.baseURI).href, { headers })
  if (status >= 400) throw new Error(`The server answered ${status}`)
  return bytes
}
export async function open(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], isDrawing(bytes) ? { type: 'image/svg+xml' } : undefined)), image = new window.Image()
  image.src = url
  try { await image.decode() } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
  return image
}
const isDrawing = bytes => /<svg[\s>]/.test(new TextDecoder().decode(bytes.subarray(0, 400)))
export const openPicture = async (uri, headers) => open(await bytesOf(uri, headers))

/** Draws a picture at another size, turned in steps of 90 degrees. */
export function draw(image, width, height, { rotation = 0, from } = {}) {
  const turns = ((Math.round(rotation / 90) % 4) + 4) % 4, lies = turns % 2, canvas = lies ? canvasOf(height, width) : canvasOf(width, height), c = pen(canvas), { x = 0, y = 0, width: wide = image.naturalWidth ?? image.width, height: high = image.naturalHeight ?? image.height } = from ?? {}
  c.translate(canvas.width / 2, canvas.height / 2)
  c.rotate(turns * Math.PI / 2)
  c.drawImage(image, x, y, wide, high, -width / 2, -height / 2, width, height)
  return canvas
}
/** A JPEG has no holes: what shows through is white. */
export function onWhite(canvas) {
  const c = canvas.getContext('2d')
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalCompositeOperation = 'destination-over'
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}
/** Keeps what is drawn as a file of the phone, in `folder` under a name of its own. */
export async function keep(canvas, { folder = caches, format = 'jpg', quality = 1, name, base64 = false } = {}) {
  const isPNG = /png/i.test(format), ending = isPNG ? 'png' : 'jpg', blob = await toFile(isPNG ? canvas : onWhite(canvas), isPNG ? 'image/png' : 'image/jpeg', Math.min(Math.max(quality, 0), 1)), bytes = new Uint8Array(await blob.arrayBuffer()), path = `${pathOf(folder)}/${name ?? newName(ending)}`
  disk.makeFolder(pathOf(folder), { all: true })
  disk.write(path, bytes)
  return { path, uri: uriOf(path), name: path.split('/').pop(), size: bytes.length, width: canvas.width, height: canvas.height, type: blob.type, ...base64 && { base64: toBase64(bytes) } }
}
/** A film's address as the browser can load it. */
export const filmOf = async uri => (/^ph:|^assets-library:/.test(uri) ? URL.createObjectURL(new Blob([await bytesOf(uri)], { type: 'video/mp4' })) : isFile(uri) || disk.isFile(pathOf(uri)) ? lend(uri) : uri)
