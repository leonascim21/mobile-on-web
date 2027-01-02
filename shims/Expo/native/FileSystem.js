// The file system with `File` and `Directory`. Most of it answers at once. What became a promise in a later SDK is done by
// the time it gives one back, so it fits both.
import { config } from '../about'
import { CodedError, Emitter, native, Shared } from './base'
import { addBlob, bundle, caches, disk, documents, endingOf, fromBase64, md5, newName, onChange, pathOf, toBase64, toBytes, toText, typeOf, uriOf } from './system/disk'
import { pickFiles, preview } from './system/files'
import { download, stop, upload } from './system/transfer'

const sdk = Number.parseInt(config.sdkVersion, 10) || 99
/** Texts and bytes came at once before SDK 54. */
const later = value => (sdk < 54 ? value : Promise.resolve(value))
const fail = (code, message) => { throw new CodedError(code, message) }
const addressOf = one => (typeof one === 'string' ? one : one?.uri)
const join = parts => parts.map(addressOf).map((one, index) => (index ? one.replace(/^\/+/, '') : one).replace(/(.)\/+$/, '$1')).join('/')
const hex = async (algorithm, bytes) => [...new Uint8Array(await crypto.subtle.digest(algorithm, bytes))].map(one => one.toString(16).padStart(2, '0')).join('')

/** What files and folders have in common. */
class Node {
  constructor(...parts) { this.path = pathOf(join(parts)) }
  validatePath() {}
  get node() { return disk.get(this.path) }
  get exists() { return this.isFolder ? disk.isFolder(this.path) : disk.isFile(this.path) }
  get modificationTime() { return this.node?.modified ?? null }
  get lastModified() { return this.modificationTime }
  get creationTime() { return this.node?.created ?? null }
  needed() { if (!this.exists) fail('ERR_DOES_NOT_EXIST', `'${this.uri}' does not exist`) }
  delete() { this.needed(); disk.remove(this.path) }
  relocate(to, move, { overwrite = false } = {}) {
    this.needed()
    const target = to.path ?? pathOf(addressOf(to)), isInside = to.isFolder && (!this.isFolder || disk.isFolder(target)), place = isInside ? `${target}/${this.path.split('/').pop()}` : target
    if (disk.get(place) && place !== this.path) {
      if (!overwrite) fail('ERR_DESTINATION_ALREADY_EXISTS', `Destination '${uriOf(place)}' already exists`)
      disk.remove(place)
    }
    disk.copy(this.path, place, { move })
    if (move) this.path = place
  }
  copySync(to, options) { this.relocate(to, false, options) }
  moveSync(to, options) { this.relocate(to, true, options) }
  copy(to, options) { this.copySync(to, options); return Promise.resolve() }
  move(to, options) { this.moveSync(to, options); return Promise.resolve() }
  rename(name) {
    this.needed()
    const place = this.path.replace(/[^/]+$/, name)
    if (disk.get(place)) fail('ERR_DESTINATION_ALREADY_EXISTS', `'${uriOf(place)}' already exists`)
    disk.copy(this.path, place, { move: true })
    this.path = place
  }
  toJSON() { return { uri: this.uri } }
}

class FileSystemFile extends Node {
  get uri() { return uriOf(this.path) }
  get contentUri() { return this.uri }
  get size() { return this.node?.bytes?.length ?? (sdk < 54 ? null : 0) }
  get type() { return typeOf(this.path) }
  get md5() { return this.exists ? md5(this.node.bytes) : null }
  bytesSync() { return disk.read(this.path).slice() }
  textSync() { return toText(disk.read(this.path)) }
  base64Sync() { return toBase64(disk.read(this.path)) }
  bytes() { return later(this.bytesSync()) }
  text() { return later(this.textSync()) }
  base64() { return later(this.base64Sync()) }
  writeSync(content, { encoding, append } = {}) {
    let bytes = typeof content === 'string' ? (encoding === 'base64' ? fromBase64(content) : toBytes(content)) : content instanceof ArrayBuffer ? new Uint8Array(content.slice(0)) : new Uint8Array(content.buffer, content.byteOffset, content.byteLength).slice()
    if (append && this.exists) bytes = new Uint8Array([...disk.read(this.path), ...bytes])
    disk.write(this.path, bytes)
  }
  write(content, options) { this.writeSync(content, options); return Promise.resolve() }
  create({ intermediates, overwrite } = {}) {
    if (this.exists && !overwrite) fail('ERR_ALREADY_EXISTS', `'${this.uri}' already exists`)
    if (intermediates) disk.makeFolder(this.path.replace(/\/[^/]+$/, ''), { all: true })
    disk.write(this.path, new Uint8Array())
  }
  info(options) { return this.exists ? { exists: true, uri: this.uri, size: this.size, modificationTime: this.modificationTime, creationTime: this.creationTime, ...options?.md5 && { md5: this.md5 } } : { exists: false, uri: this.uri } }
  digest(algorithm) { return algorithm === 'MD5' ? Promise.resolve(this.md5) : hex(algorithm, disk.read(this.path)) }
  open(mode = 'rw') { this.needed(); return new Handle(this.path, mode) }
  canPreview() { return Promise.resolve(this.exists) }
  preview(options) { return preview(this.uri, options?.title) }
}

class Handle {
  constructor(path, mode) {
    this.path = path
    if (mode === 'wt') disk.write(path, new Uint8Array())
    this.offset = mode === 'wa' ? this.size : 0
  }
  get size() { return this.path ? disk.size(this.path) : null }
  close() { this.path = this.offset = null }
  needed() { if (!this.path) fail('ERR_UNABLE_TO_READ_HANDLE', 'The file handle is closed') }
  readBytesSync(length) {
    this.needed()
    const bytes = disk.read(this.path).slice(this.offset, this.offset + length)
    this.offset += bytes.length
    return bytes
  }
  writeBytesSync(bytes) {
    this.needed()
    const before = disk.read(this.path), all = new Uint8Array(Math.max(before.length, this.offset + bytes.length))
    all.set(before)
    all.set(bytes, this.offset)
    disk.write(this.path, all)
    this.offset += bytes.length
  }
  readBytes(length) { const bytes = this.readBytesSync(length); return sdk < 58 ? bytes : Promise.resolve(bytes) }
  writeBytes(bytes) { this.writeBytesSync(bytes); return Promise.resolve() }
}

class FileSystemDirectory extends Node {
  isFolder = true
  get uri() { return `${uriOf(this.path)}/` }
  get size() { return this.exists ? disk.size(this.path) : null }
  create({ intermediates, overwrite, idempotent } = {}) {
    if (this.exists) {
      if (idempotent) return
      if (!overwrite) fail('ERR_ALREADY_EXISTS', `'${this.uri}' already exists`)
      disk.remove(this.path)
    }
    disk.makeFolder(this.path, { all: intermediates })
  }
  createFile(name) { const file = new FileSystemFile(this, name); file.create(); return file }
  createDirectory(name) { const folder = new FileSystemDirectory(this, name); folder.create(); return folder }
  listAsRecords() { this.needed(); return disk.list(this.path).map(path => ({ isDirectory: disk.isFolder(path), uri: disk.isFolder(path) ? `${uriOf(path)}/` : uriOf(path) })) }
  info() { return this.exists ? { exists: true, uri: this.uri, size: this.size, modificationTime: this.modificationTime, creationTime: this.creationTime, files: disk.list(this.path).map(path => path.split('/').pop()) } : { exists: false, uri: this.uri } }
}

const nameFor = (url, response) => /filename="?([^";]+)/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? (decodeURIComponent(new URL(url).pathname.split('/').pop()) || `download.${endingOf(response.headers.get('content-type'))}`)
async function fetchFile(url, to, { headers, idempotent } = {}, name, tell) {
  const { path, status } = await download(url, response => {
    if (!response.ok) fail('ERR_UNABLE_TO_DOWNLOAD', `Unable to download a file: response has status ${response.status}`)
    const place = to.isFolder ? `${to.path}/${nameFor(url, response)}` : to.path
    if (disk.get(place) && !idempotent) fail('ERR_DESTINATION_ALREADY_EXISTS', `Destination '${uriOf(place)}' already exists`)
    return place
  }, { headers, name, tell })
  return status && uriOf(path)
}

class FileSystemDownloadTask extends Shared {
  /** Nothing, if it was paused. */
  async start(url, to, options) {
    try {
      return await fetchFile(url, to, { ...options, idempotent: true }, this, (bytesWritten, totalBytes) => this.emit('progress', { bytesWritten, totalBytes }))
    } catch (error) {
      if (this.isPaused && error.name === 'AbortError') return null
      throw error
    }
  }
  pause() { this.isPaused = true; stop(this); return { resumeData: 'start' } }
  resume(url, to, _, options) { this.isPaused = false; return this.start(url, to, options) }
  cancel() { stop(this) }
  async acknowledgeBackgroundCompletionAsync() {}
}
class FileSystemUploadTask extends Shared {
  start(url, file, options) { return upload(url, file.path, { ...options, name: this, tell: (bytesSent, totalBytes) => this.emit('progress', { bytesSent, totalBytes }) }) }
  cancel() { stop(this) }
}
class FileSystemWatcher extends Emitter {
  constructor(uri, { debounce = 100 } = {}) { super(); this.path = pathOf(uri); this.debounce = debounce }
  start() {
    let timers = {}
    const end = onChange(({ type, path, isFolder }) => {
      if (path !== this.path && path.slice(0, path.lastIndexOf('/')) !== this.path) return
      clearTimeout(timers[path])
      timers[path] = setTimeout(() => this.emit('change', { type, path: uriOf(path), isDirectory: isFolder }), this.debounce)
    })
    this.stop = () => { end(); Object.values(timers).forEach(clearTimeout); timers = {} }
  }
  stop() {}
}

const module = native('FileSystem', {
  FileSystemFile, FileSystemDirectory, FileSystemDownloadTask, FileSystemUploadTask, FileSystemWatcher,
  documentDirectory: documents, cacheDirectory: caches, bundleDirectory: bundle, appleSharedContainers: {}, totalDiskSpace: 255989469184, availableDiskSpace: 178241024000,
  info(uri) { const path = pathOf(uri); return { exists: !!disk.get(path), isDirectory: disk.get(path) ? disk.isFolder(path) : null } },
  downloadFileAsync: (url, to, options, name) => fetchFile(url, to, options, name, (bytesWritten, totalBytes) => module.emit('downloadProgress', { uuid: name, data: { bytesWritten, totalBytes } })),
  cancelDownloadAsync: async name => stop(name),
  async pickFileAsync(options, type) {
    const { mimeTypes = type, multipleFiles } = typeof options === 'object' && options ? options : {}
    const files = await pickFiles({ types: [mimeTypes ?? []].flat(), multiple: multipleFiles })
    if (!files.length) fail('ERR_FILE_PICKING_CANCELLED', 'File picking was cancelled by the user')
    const all = await Promise.all(files.map(async file => ({ uri: await addBlob(`${caches}${newName('picked')}/`, file, file.name) })))
    return multipleFiles ? all : all[0]
  },
  async pickDirectoryAsync() { return { uri: documents } },
  canPreview: async files => files.every(file => file.exists),
  preview: async (files, index) => preview(files[index].uri),
})
export default module
