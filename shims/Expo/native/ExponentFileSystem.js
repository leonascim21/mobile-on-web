// The older file system, which takes addresses and always answers later.
import { CodedError, native } from './base'
import { bundle, caches, disk, documents, fromBase64, load, md5, pathOf, toBase64, toBytes, toText, uriOf } from './system/disk'
import { download, stop, upload } from './system/transfer'

const isBase64 = ({ encoding } = {}) => encoding?.toLowerCase() === 'base64'
const isOutside = uri => /^(?:https?|blob|data):/i.test(uri)
async function start(url, uri, { headers, md5: hash } = {}, name) {
  const { bytes, path, ...rest } = await download(url, pathOf(uri), { headers, name, tell: (totalBytesWritten, totalBytesExpectedToWrite) => module.emit('expo-file-system.downloadProgress', { uuid: name, data: { totalBytesWritten, totalBytesExpectedToWrite } }) })
  return { uri, ...rest, ...hash && { md5: md5(bytes) } }
}
/** What is given up ends with nothing, not with an error. */
const given = async work => { try { return await work } catch (error) { if (error.name === 'AbortError') return null; throw error } }
const send = (url, uri, options, name) => upload(url, pathOf(uri), { ...options, name, tell: (totalBytesSent, totalBytesExpectedToSend) => module.emit('expo-file-system.uploadProgress', { uuid: name, data: { totalBytesSent, totalBytesExpectedToSend } }) })

const module = native('ExponentFileSystem', {
  documentDirectory: documents, cacheDirectory: caches, bundleDirectory: bundle,
  async getInfoAsync(uri, options) {
    if (isOutside(uri)) return load(uri).then(({ bytes }) => ({ exists: true, uri, isDirectory: false, size: bytes.length, modificationTime: Date.now() / 1000 }), () => ({ exists: false, uri, isDirectory: false }))
    const path = pathOf(uri), node = disk.get(path)
    if (!node) return { exists: false, uri, isDirectory: false }
    return { exists: true, uri: uriOf(path) + (node.bytes ? '' : '/'), isDirectory: !node.bytes, size: disk.size(path), modificationTime: node.modified / 1000, ...options?.md5 && node.bytes && { md5: md5(node.bytes) } }
  },
  async readAsStringAsync(uri, options) {
    let { bytes } = await load(uri)
    if (options?.position !== undefined || options?.length !== undefined) bytes = bytes.subarray(options.position ?? 0, options.length === undefined ? undefined : (options.position ?? 0) + options.length)
    return isBase64(options) ? toBase64(bytes) : toText(bytes)
  },
  async writeAsStringAsync(uri, text, options) {
    let bytes = isBase64(options) ? fromBase64(text) : toBytes(text)
    const path = pathOf(uri)
    if (options?.append && disk.isFile(path)) bytes = new Uint8Array([...disk.read(path), ...bytes])
    disk.write(path, bytes)
  },
  async deleteAsync(uri, options) {
    if (disk.get(pathOf(uri))) disk.remove(pathOf(uri))
    else if (!options?.idempotent) throw new CodedError('ERR_FILESYSTEM_CANNOT_FIND_FILE', `File '${uri}' could not be deleted because it could not be found`)
  },
  async moveAsync({ from, to }) { disk.copy(pathOf(from), pathOf(to), { move: true }) },
  async copyAsync({ from, to }) {
    if (isOutside(from)) disk.write(pathOf(to), (await load(from)).bytes)
    else disk.copy(pathOf(from), pathOf(to))
  },
  async makeDirectoryAsync(uri, options) {
    if (disk.get(pathOf(uri)) && !options?.intermediates) throw new CodedError('ERR_FILESYSTEM_CANNOT_CREATE_DIRECTORY', `Directory '${uri}' could not be created because it already exists`)
    disk.makeFolder(pathOf(uri), { all: options?.intermediates })
  },
  async readDirectoryAsync(uri) {
    if (!disk.isFolder(pathOf(uri))) throw new CodedError('ERR_FILESYSTEM_CANNOT_READ_DIRECTORY', `Directory '${uri}' could not be read`)
    return disk.list(pathOf(uri)).map(one => one.split('/').pop())
  },
  getFreeDiskStorageAsync: async () => 178241024000, getTotalDiskCapacityAsync: async () => 255989469184,
  downloadAsync: start,
  uploadAsync: (url, uri, options) => send(url, uri, options),
  uploadTaskStartAsync: (url, uri, name, options) => given(send(url, uri, options, name)),
  // What was there already is loaded again: a browser can’t go on in the middle.
  downloadResumableStartAsync: (url, uri, name, options) => given(start(url, uri, options, name)),
  downloadResumablePauseAsync: async name => { stop(name); return { resumeData: '' } },
  networkTaskCancelAsync: async name => stop(name),
})
export default module
