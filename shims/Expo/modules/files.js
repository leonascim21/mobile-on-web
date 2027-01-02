// The phone's disk for react-native-fs, react-native-blob-util and the packages they come from or became.
import { DeviceEventEmitter } from 'react-native'
import { provide } from '../react-native/NativeModules'
import { hex, web } from '../native/crypto/bytes'
import { bundle, caches, disk, documents, fromBase64, home, lend, load, md5, pathOf, temporary, toBase64, toBytes, toText, typeOf, uriOf } from '../native/system/disk'
import { pickFiles, preview } from '../native/system/files'
import { fileOf, photos } from '../native/system/photos'
import { shareFile } from '../native/system/share'

const failure = (code, message) => Object.assign(new Error(message), { code })
/** Paths aren't addresses: a `%` or `?` in one is part of a name. */
const plain = path => (/^bundle-assets:\/\//.test(path) ? pathOf(uriOf(`${pathOf(bundle)}/${path.slice(16)}`)) : /^file:/.test(path) ? pathOf(path) : pathOf(uriOf(String(path))))
const nameOf = path => path.split('/').pop()
const missing = path => failure('ENOENT', `ENOENT: no such file or directory, open '${path}'`)
function found(path) {
  const at = plain(path), node = disk.get(at)
  if (!node) throw missing(path)
  return { at, node }
}
function read(path) {
  const { at, node } = found(path)
  if (!node.bytes) throw failure('EISDIR', 'EISDIR: illegal operation on a directory, read')
  return disk.read(at)
}
function write(path, bytes, { at: from, append } = {}) {
  const at = plain(path), parent = at.slice(0, at.lastIndexOf('/')) || '/'
  if (!disk.isFolder(parent)) throw missing(path)
  if (disk.isFolder(at)) throw failure('EISDIR', `EISDIR: illegal operation on a directory, open '${path}'`)
  const before = (append || from !== undefined) && disk.isFile(at) ? disk.read(at) : new Uint8Array(0), start = append || from < 0 ? before.length : from ?? 0
  const all = new Uint8Array(Math.max(before.length, start + bytes.length))
  all.set(before)
  all.set(bytes, start)
  disk.write(at, all)
}
function copy(from, to, options) {
  const { at } = found(from), into = plain(to)
  if (disk.get(into)) throw failure('EEXIST', `“${nameOf(at)}” couldn’t be copied because an item with the same name already exists.`)
  if (!disk.isFolder(into.slice(0, into.lastIndexOf('/')))) throw missing(to)
  disk.copy(at, into, options)
}
async function hash(path, kind) {
  const bytes = read(path), name = { sha1: 'SHA-1', sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512' }[kind]
  if (kind === 'md5') return md5(bytes)
  if (!name) throw failure('Error', `Invalid hash algorithm '${kind}'`)
  return hex(new Uint8Array(await web.subtle.digest(name, bytes)))
}
function group(name) {
  const path = `${pathOf(home)}/Groups/${name}`
  disk.makeFolder(path, { all: true })
  return path
}
const space = { total: 256e9, free: 128e9 }, library = `${home}Library/`

const running = new Map()
/** Asks a server, and tells how far it has come. */
async function request(id, url, { timeout, ...options }, { begin, tell } = {}) {
  const control = new AbortController(), clock = timeout > 0 && setTimeout(() => control.abort(failure('ETIMEDOUT', 'The request timed out.')), timeout)
  running.set(`${id}`, control)
  try {
    const response = await window.fetch(url, { ...options, signal: control.signal }), all = Number(response.headers.get('content-length')) || -1, parts = [], reader = response.body?.getReader()
    begin?.(response, all)
    let size = 0
    for (let part = await reader?.read(); part && !part.done; part = await reader.read()) {
      parts.push(part.value)
      tell?.(size += part.value.length, all, part.value)
    }
    return { status: response.status, url: response.url, headers: Object.fromEntries(response.headers), bytes: new Uint8Array(await new Blob(parts).arrayBuffer()) }
  } finally {
    clearTimeout(clock)
    running.delete(`${id}`)
  }
}
const stop = id => running.get(`${id}`)?.abort(failure('Aborted', 'Download has been aborted'))

// react-native-fs and @dr.pogodin/react-native-fs, of which the second sends bytes instead of Base64.
const listeners = {}
const on = name => listener => { (listeners[name] ??= new Set()).add(listener); return { remove: () => listeners[name].delete(listener) } }
const emit = (name, told) => { DeviceEventEmitter.emit(name, told); for (const one of listeners[name] ?? []) one(told) }
const buffers = []
const details = (at, { bytes, created, modified }) => ({ name: nameOf(at), path: at, ctime: created / 1000, mtime: modified / 1000, size: bytes?.length ?? 64, type: bytes ? 'NSFileTypeRegular' : 'NSFileTypeDirectory', mode: bytes ? 420 : 493 })
const manager = (from, to) => ({
  exists: async path => !!disk.get(plain(path)), mkdir: async path => { if (disk.isFile(plain(path))) throw failure('EEXIST', `EEXIST: file already exists, mkdir '${path}'`); disk.makeFolder(plain(path), { all: true }) },
  async readDir(path) { const { at, node } = found(path); if (node.bytes) throw failure('ENOTDIR', `ENOTDIR: not a directory, scandir '${path}'`); return disk.list(at).map(one => details(one, disk.get(one))) },
  async stat(path) { const { at, node } = found(path); return { ...details(at, node), originalFilepath: at } },
  readFile: async path => to(read(path)), read: async (path, length, position) => to(read(path).slice(position, length ? position + length : undefined)), getArrayBuffer: id => { const all = buffers[id]; delete buffers[id]; return all },
  writeFile: async (path, data) => write(path, from(data)), appendFile: async (path, data) => write(path, from(data), { append: true }), write: async (path, data, position) => write(path, from(data), { at: position }),
  unlink: async path => disk.remove(found(path).at), copyFile: async (one, other) => copy(one, other), copyFolder: async (one, other) => copy(one, other), moveFile: async (one, other) => copy(one, other, { move: true }),
  hash, touch: async (path, times, created) => { const { node } = found(path), { mtime = times, ctime = created } = times ?? {}; if (mtime) node.modified = +mtime; if (ctime) node.created = +ctime },
  getFSInfo: async () => ({ totalSpace: space.total, freeSpace: space.free, totalSpaceEx: 0, freeSpaceEx: 0 }), getAllExternalFilesDirs: async () => [], scanFile: async () => null, pathForGroup: async name => group(name), pathForBundle: async name => { const path = `${pathOf(bundle)}/${name}.bundle`; if (disk.isFolder(path)) return path; throw failure('ENOENT', `ENOENT: no bundle '${name}' found`) },
  async downloadFile({ jobId, fromUrl, toFile, headers, backgroundTimeout, readTimeout }) {
    const { status, bytes } = await request(jobId, fromUrl, { headers, timeout: readTimeout ?? backgroundTimeout }, {
      begin: (response, all) => emit('DownloadBegin', { jobId, statusCode: response.status, contentLength: all, headers: Object.fromEntries(response.headers) }), tell: (size, all) => emit('DownloadProgress', { jobId, contentLength: all, bytesWritten: size }),
    })
    const isGood = status >= 200 && status < 300
    if (isGood) write(toFile, bytes)
    return { jobId, statusCode: status, bytesWritten: isGood ? bytes.length : 0 }
  },
  stopDownload: stop, stopUpload: stop, resumeDownload() {}, isResumable: async () => false, completeHandlerIOS: async () => {},
  async uploadFiles({ jobId, toUrl, files, headers, fields, method = 'POST', binaryStreamOnly }) {
    const form = new FormData(), parts = files.map(({ name, filename, filepath, filetype }) => [name ?? filename, new Blob([read(filepath)], { type: filetype ?? typeOf(filepath) }), filename ?? nameOf(filepath)]), size = parts.reduce((sum, [, blob]) => sum + blob.size, 0)
    for (const [name, value] of Object.entries(fields ?? {})) form.append(name, value)
    for (const part of parts) form.append(...part)
    emit('UploadBegin', { jobId })
    const { status, headers: answered, bytes } = await request(jobId, toUrl, { method, headers, body: binaryStreamOnly ? parts[0][1] : form })
    emit('UploadProgress', { jobId, totalBytesExpectedToSend: size, totalBytesSent: size })
    return { jobId, statusCode: status, headers: answered, body: toText(bytes) }
  },
  async copyAssetsFileIOS(uri, into, width, height) {
    const photo = photos().find(one => uri.includes(one.id))
    if (!photo) throw failure('ENOENT', `The photo library has no ${uri}`)
    const { bytes } = await load(await fileOf(photo)), by = width && height ? Math.min(1, Math.max(width / photo.width, height / photo.height)) : 1
    if (by === 1) write(into, bytes)
    else {
      const picture = await createImageBitmap(new Blob([bytes])), canvas = Object.assign(document.createElement('canvas'), { width: Math.round(photo.width * by), height: Math.round(photo.height * by) })
      canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height)
      write(into, fromBase64(canvas.toDataURL('image/jpeg', 0.9)))
    }
    return into
  },
  async copyAssetsVideoIOS(uri, into) { const photo = photos().find(one => uri.includes(one.id)); if (!photo) throw failure('ENOENT', `The photo library has no ${uri}`); write(into, (await load(await fileOf(photo))).bytes); return into },
  pickFile: async ({ mimeTypes = [] }) => Promise.all((await pickFiles({ types: mimeTypes })).map(async file => { const path = `${pathOf(temporary)}/${file.name}`; write(path, new Uint8Array(await file.arrayBuffer())); return path })),
  onDownloadBegin: on('DownloadBegin'), onDownloadProgress: on('DownloadProgress'), onDownloadResumable: on('DownloadResumable'), onUploadBegin: on('UploadBegin'), onUploadProgress: on('UploadProgress'),
})
const folders = { MainBundlePath: pathOf(bundle), CachesDirectoryPath: pathOf(caches), DocumentDirectoryPath: pathOf(documents), TemporaryDirectoryPath: pathOf(temporary), LibraryDirectoryPath: pathOf(library), FileTypeRegular: 'NSFileTypeRegular', FileTypeDirectory: 'NSFileTypeDirectory', FileProtectionKeys: Object.fromEntries(['Complete', 'CompleteUnlessOpen', 'CompleteUntilFirstUserAuthentication', 'None'].map(one => [`FileProtection${one}`, `NSFileProtection${one}`])) }
const base64 = manager(fromBase64, toBase64), named = Object.fromEntries(Object.entries(folders).map(([name, value]) => [`RNFS${name}`, value]))
disk.makeFolder(pathOf(library), { all: true })

// react-native-blob-util and rn-fetch-blob. Before version 1 they gave a function to call at the end, and since then they wait for a promise.
const two = work => (...given) => {
  const done = typeof given.at(-1) === 'function' && given.pop(), result = (async () => work(...given))()
  if (!done) return result
  result.then(value => done(null, value), error => done(error.message))
}
const ofCode = { utf8: toBytes, base64: fromBase64, ascii: data => (Array.isArray(data) ? Uint8Array.from(data) : toBytes(data)), uri: path => read(path) }
const toCode = { utf8: toText, base64: toBase64, ascii: bytes => [...bytes] }
const inCode = (bytes, code = 'utf8') => (toCode[code.toLowerCase()] ?? toText)(bytes)
const outOf = (data, code = 'utf8') => (ofCode[code.toLowerCase()] ?? toBytes)(data)
function put(path, bytes, append) {
  const at = plain(path)
  disk.makeFolder(at.slice(0, at.lastIndexOf('/')), { all: true })
  write(path, bytes, { append })
  return bytes.length
}
const state = (at, { bytes, created, modified }) => ({ filename: nameOf(at), path: at, size: bytes?.length ?? 64, type: bytes ? 'file' : 'directory', lastModified: modified, created })
const asText = bytes => { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { /* Not a text. */ } }

/** The module under each name that it has had. */
function blobs(name) {
  const streams = new Map(), reports = {}, tell = (event, told) => DeviceEventEmitter.emit(`${name}${event}`, told)
  const fileIn = text => { const [, path] = new RegExp(`^${name}-(?:file|content)://(?:file://)?(.*)$`, 's').exec(text) ?? []; return path }
  const bodyOf = (data, kind) => {
    const file = typeof data === 'string' ? fileIn(data) ?? (kind === 'file' ? data : undefined) : undefined
    return file !== undefined ? new Blob([read(file)], { type: typeOf(file) }) : kind === 'base64' ? new Blob([fromBase64(data)]) : data
  }
  async function send(options, id, method, url, headers, body, done) {
    let info = { taskId: id, state: '2', headers: {}, redirects: [url], respType: '', timeout: false, status: 0 }
    try {
      if (options.range) headers = { ...headers, Range: `bytes=${options.range.from}-` }
      const local = /^(?:file:|\/)/.test(url), { status, bytes } = await request(id, local ? lend(uriOf(plain(url))) : url, { method, headers, body: /^(?:GET|HEAD)$/i.test(method) ? undefined : body, timeout: options.timeout }, {
        begin(response) {
          const type = response.headers.get('content-type') ?? ''
          info = { ...info, status: response.status, headers: Object.fromEntries(response.headers), redirects: response.url && response.url !== url ? [url, response.url] : [url], respType: /json/.test(type) ? 'json' : /^text/.test(type) ? 'text' : 'blob' }
          tell('State', info)
        },
        tell(written, total, part) { const every = reports[id]; if (every && (written === total || Date.now() - every.last >= every.interval)) { every.last = Date.now(); tell('Progress', { taskId: id, written: `${written}`, total: `${total}`, chunk: part.length < 1e5 ? asText(part) ?? '' : '' }) } },
      })
      if (reports[id]?.up && body) { const size = body.size ?? body.length ?? 0; tell('Progress-upload', { taskId: id, written: `${size}`, total: `${size}` }) }
      const path = options.path ?? (options.fileCache || (options.auto && info.respType === 'blob') ? `${pathOf(documents)}/${name}_tmp/${name}Tmp_${options.key ? md5(toBytes(options.key)) : id}${options.appendExt ? `.${options.appendExt}` : ''}` : undefined)
      if (path) { put(path, bytes, status === 206 && !!options.range); done(null, 'path', path, info); return }
      const text = asText(bytes)
      done(null, ...text === undefined ? ['base64', toBase64(bytes)] : ['utf8', text], info)
    } catch (error) {
      const message = error.message || 'The Internet connection appears to be offline.', code = error.code === 'ETIMEDOUT' ? 'ETIMEDOUT' : 'ECONNECTION'
      done(isNew ? { code, message } : message, null, null, { ...info, timeout: code === 'ETIMEDOUT' })
    } finally { delete reports[id] }
  }
  // Since version 1 each of a stream's calls gives a promise, and nothing is given a function but requests.
  let isNew = false
  return {
    getConstants: () => ({ DocumentDir: pathOf(documents), CacheDir: pathOf(caches), LibraryDir: pathOf(library), MainBundleDir: pathOf(bundle), TemporaryDir: pathOf(temporary), ApplicationSupportDir: `${pathOf(library)}/Application Support`, ...Object.fromEntries([['Download', 'Downloads'], ['Movie', 'Movies'], ['Music', 'Music'], ['Picture', 'Pictures']].map(([key, folder]) => [`${key}Dir`, `${pathOf(home)}/${folder}`])) }),
    fetchBlob(options, id, method, url, headers, body, done) { isNew ||= 'bodyType' in options; send(options, id, method, url, headers, bodyOf(body, options.bodyType ?? (/;base64|application\/octet/i.test(headers['Content-Type'] ?? headers['content-type'] ?? '') ? 'base64' : undefined)), done) },
    fetchBlobForm(options, id, method, url, headers, parts, done) {
      const form = new FormData()
      for (const { name: key, filename, type, data, kind } of parts) { const value = bodyOf(data, kind ?? (filename ? 'base64' : undefined)); if (filename || value instanceof Blob) form.append(key, new Blob([value], { type: type ?? value.type }), filename ?? 'file'); else form.append(key, value) }
      send(options, id, method, url, Object.fromEntries(Object.entries(headers).filter(([key]) => key.toLowerCase() !== 'content-type')), form, done)
    },
    cancelRequest: two(stop), enableProgressReport: (id, interval) => { reports[id] = { ...reports[id], interval, last: 0 } }, enableUploadProgressReport: id => { reports[id] = { interval: 250, last: 0, ...reports[id], up: true } },
    createFile: async (path, data, code) => { if (disk.get(plain(path))) throw failure('EEXIST', `File at path ${path} already exists`); put(path, outOf(data, code)); return path }, createFileASCII: async (path, data) => { if (disk.get(plain(path))) throw failure('EEXIST', `File at path ${path} already exists`); put(path, Uint8Array.from(data)); return path },
    writeFile: async (path, code, data, isChanged, append) => put(path, outOf(data, code), append), writeFileArray: async (path, data, append) => put(path, Uint8Array.from(data), append),
    readFile: async (path, code) => inCode(read(path), code), readRange: async (path, position, length) => toBase64(read(path).slice(position, length < 0 ? undefined : position + length)), writeRange: async (path, data, position) => { const bytes = fromBase64(data); write(path, bytes, { at: position }); return bytes.length },
    exists: (path, done) => { const at = plain(path), isThere = !!disk.get(at), isFolder = disk.isFolder(at); if (done) done(isThere, isFolder); else return Promise.resolve({ exists: isThere, isDirectory: isFolder }) },
    unlink: two(path => { const at = plain(path); if (disk.get(at)) disk.remove(at) }), removeSession: two(paths => { for (const path of paths) disk.remove(plain(path)) }), ls: async path => { const { at, node } = found(path); if (node.bytes) throw failure('ENOTDIR', `Not a directory '${path}'`); return disk.list(at).map(nameOf) },
    stat: two(path => { const { at, node } = found(path); return state(at, node) }), lstat: two(path => { const { at, node } = found(path); return node.bytes ? [state(at, node)] : disk.list(at).map(one => state(one, disk.get(one))) }),
    cp: two((from, to) => { copy(from, to); return true }), mv: two((from, to) => { copy(from, to, { move: true }); return true }), mkdir: async path => { if (disk.get(plain(path))) throw failure('EEXIST', `Folder at path ${path} already exists`); disk.makeFolder(plain(path), { all: true }); return true },
    hash, slice: async (from, to, start, end) => { put(to, read(from).slice(start, end)); return to }, df: two(() => space), touch: base64.touch, setAttributes: async () => {}, excludeFromBackupKey: async () => [], bundlePath: base64.pathForBundle, pathForAppGroup: async group_ => group(group_), syncPathAppGroup: group, getExternalDirs: async () => [],
    writeStream(path, code, append, done) {
      const id = `${Math.random()}`.slice(2)
      try { put(path, new Uint8Array(0), append); if (!append) write(path, new Uint8Array(0)) } catch (error) { if (done) return done(error.code ?? 'EUNSPECIFIED', error.message); return Promise.reject(error) }
      streams.set(id, { path, code })
      if (done) done(null, null, id); else return Promise.resolve(id)
    },
    writeChunk: two((id, data) => { const { path, code } = streams.get(id); write(path, outOf(data, code), { append: true }) }), writeArrayChunk: two((id, data) => write(streams.get(id).path, Uint8Array.from(data), { append: true })), closeStream: two(id => { streams.delete(id) }),
    async readStream(path, code, size, tick, id) {
      const say = (event, detail, more) => tell('Filesystem', { event, streamId: id, detail, ...more })
      try {
        const bytes = read(path), step = (code.toLowerCase() === 'base64' ? 3 : 1) * Math.max(1, Math.floor((size || 4096) / (code.toLowerCase() === 'base64' ? 3 : 1)))
        for (let at = 0; at < bytes.length;) {
          let end = Math.min(bytes.length, at + step)
          // No letter is cut in two.
          if (code.toLowerCase() === 'utf8') while (end < bytes.length && (bytes[end] & 192) === 128) end++
          await new Promise(done => setTimeout(done, Math.max(0, tick)))
          say('data', inCode(bytes.slice(at, end), code))
          at = end
        }
        say('end', '')
      } catch (error) { say('error', error.message, { code: error.code ?? 'EUNSPECIFIED' }) }
    },
    presentPreview: async uri => { found(uri); preview(uri); return [] }, presentOptionsMenu: async uri => { found(uri); shareFile(uri); return [] }, presentOpenInMenu: async uri => { found(uri); shareFile(uri); return [] },
    pickFiles: async ({ mime, multiple }) => Promise.all((await pickFiles({ types: mime, multiple })).map(async file => { const path = `${pathOf(temporary)}/${file.name}`; put(path, new Uint8Array(await file.arrayBuffer())); return { uri: uriOf(path), path, name: file.name, size: file.size, mime: file.type || typeOf(file.name) } })),
    listBackgroundTasks: async () => [], attachBackgroundTask: (id, done) => done({ code: 'ENOENT', message: `No background download ${id}` }), forgetBackgroundTask: async () => {}, addListener() {}, removeListeners() {},
  }
}
provide({
  RNFSManager: { ...base64, ...named, getConstants: () => named, addListener() {}, removeListeners() {} },
  ReactNativeFs: { ...manager(data => new Uint8Array(data.slice(0)), bytes => buffers.push(bytes.slice().buffer) - 1), getConstants: () => ({ ...folders, DocumentDirectory: 0 }), addListener() {}, removeListeners() {} },
  ReactNativeBlobUtil: blobs('ReactNativeBlobUtil'), RNFetchBlob: blobs('RNFetchBlob'),
})
