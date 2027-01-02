// The phone's disk. All of it is in memory, because an app can ask for a file without waiting, and IndexedDB keeps it for the
// next visit. The page (app.html) reads that before the app starts.
import { files } from '../../bundle'
import { CodedError, kept, newId } from '../base'

const id = '4F2A9C61-7D3E-4B58-A0C4-1E6B8D95F372'
export const home = `file:///var/mobile/Containers/Data/Application/${id}/`
export const documents = `${home}Documents/`, caches = `${home}Library/Caches/`, temporary = `${home}tmp/`
export const bundle = 'file:///private/var/containers/Bundle/Application/9B17E0D2-35CA-4F6E-8A41-C2D7F0B6E853/App.app/'

const saved = window.demoDisk ?? { name: 'disk', files: [] }
/** Files have `bytes`, folders don't. Times are in milliseconds. */
const nodes = new Map(saved.files)
/** Folders that a server in the app gives out, by the port. */
const served = new Map(), ownPort = /^http:\/\/(?:localhost|127\.0\.0\.1|192\.168\.1\.24):(\d+)(?=[/?#]|$)/i
const serverOf = uri => { const port = served.size && ownPort.exec(uri)?.[1]; return port ? served.get(port) : undefined }
export const serve = (port, folder) => { if (folder) served.set(String(port), folder); else served.delete(String(port)) }
/** The path of an address, without a `/` at its end. */
export function pathOf(uri) {
  const folder = serverOf(uri)
  if (folder) { const path = pathOf(`${folder}/${String(uri).replace(ownPort, '')}`), index = `${path}/index.html`; return disk.isFile(index) ? index : path }
  const path = String(uri).replace(/^file:\/\/(?:localhost)?/, '').split(/[?#]/)[0].replace(/\/{2,}/g, '/').replace(/(.)\/$/, '$1')
  let plain = path
  try { plain = decodeURIComponent(path) } catch { /* As written, then. */ }
  const parts = []
  for (const part of plain.split('/')) if (part === '..') parts.pop(); else if (part !== '.') parts.push(part)
  return parts.join('/').replace(/^\/private(?=\/var\/)/, '') || '/'
}
export const uriOf = path => `file://${path.split('/').map(part => encodeURIComponent(part).replace(/%(?:2C|3A|40|24|26|3D|2B|3B)/g, decodeURIComponent)).join('/')}`
const parentOf = path => path.slice(0, path.lastIndexOf('/')) || '/'

const watchers = new Set()
/** Tells of every change of a file or folder. */
export const onChange = listener => { watchers.add(listener); return () => watchers.delete(listener) }
const changed = (type, path, isFolder, to) => { for (const watcher of watchers) watcher({ type, path, isFolder, to }) }

const waiting = new Set()
let timer, opened
const open = () => (opened ??= new Promise((done, fail) => {
  const request = indexedDB.open(saved.name, 1)
  request.onupgradeneeded = () => request.result.createObjectStore('files')
  request.onsuccess = () => done(request.result)
  request.onerror = () => fail(request.error)
}))
async function save() {
  clearTimeout(timer)
  timer = undefined
  const paths = [...waiting]
  waiting.clear()
  if (!paths.length) return
  try {
    const database = await open()
    await new Promise((done, fail) => {
      const write = database.transaction('files', 'readwrite'), store = write.objectStore('files')
      for (const path of paths) {
        const node = nodes.get(path)
        if (node) store.put({ bytes: node.bytes, created: node.created, modified: node.modified }, path)
        else store.delete(path)
      }
      write.oncomplete = done
      write.onerror = write.onabort = () => fail(write.error)
    })
    if (!kept.get('disk')) kept.set('disk', 1)
  } catch (error) {
    console.warn('[demo] This browser doesn’t keep the app’s files. They are gone after a reload.', error)
  }
}
function keep(path) {
  // The app's own files come with it every time.
  if (path.startsWith(pathOf(bundle))) return
  waiting.add(path)
  timer ??= setTimeout(save, 200)
}
addEventListener('pagehide', save)

function put(path, bytes) {
  const now = Date.now(), before = nodes.get(path)
  nodes.set(path, { bytes, created: before?.created ?? now, modified: now })
  for (let up = parentOf(path); up !== '/' && !nodes.has(up); up = parentOf(up)) { nodes.set(up, { created: now, modified: now }); keep(up) }
  keep(path)
  changed(before ? 'modified' : 'created', path, !bytes)
}
for (const folder of [documents, caches, temporary, bundle]) if (!nodes.has(pathOf(folder))) put(pathOf(folder))

/** What is at an address, at once. */
function loadNow(uri) {
  const request = new XMLHttpRequest()
  request.open('GET', uri, false)
  request.overrideMimeType('text/plain; charset=x-user-defined')
  try { request.send() } catch { /* An empty file, then. */ }
  const text = request.responseText ?? ''
  // One letter is one byte, unless the file says itself that it is in Unicode. The browser then reads it as that, without the mark at its start.
  return /[^\0-\x7f\uf780-\uf7ff]/.test(text) ? toBytes(`\ufeff${text}`) : Uint8Array.from(text, one => one.charCodeAt(0) & 255)
}
// What Xcode puts in the app is in its folder. The browser has an address for it already, so it is only loaded if something reads it.
for (const [place, address] of Object.entries(files)) {
  const path = `${pathOf(bundle)}/${place}`, { created, modified } = nodes.get(pathOf(bundle))
  let bytes
  for (let up = parentOf(path); !nodes.has(up); up = parentOf(up)) nodes.set(up, { created, modified })
  nodes.set(path, { created, modified, url: new URL(address, location.href).href, get bytes() { return (bytes ??= loadNow(this.url)) } })
}

const isLeaf = node => !!(node?.url ?? node?.bytes)
const below = path => [...nodes.keys()].filter(one => one.startsWith(`${path}/`))
const sizeOf = path => nodes.get(path)?.bytes?.length ?? below(path).reduce((sum, one) => sum + (nodes.get(one).bytes?.length ?? 0), 0)
const fail = (code, message) => { throw new CodedError(code, message) }

/** What the disk can do. Everything takes paths, and nothing waits. */
export const disk = {
  get: path => nodes.get(path),
  isFolder: path => nodes.has(path) && !isLeaf(nodes.get(path)),
  isFile: path => isLeaf(nodes.get(path)),
  size: sizeOf,
  list: path => [...nodes.keys()].filter(one => parentOf(one) === path && one !== path).sort(),
  read: path => nodes.get(path)?.bytes ?? fail('ERR_FILESYSTEM_CANNOT_READ_FILE', `File '${uriOf(path)}' is not readable`),
  write(path, bytes) {
    if (this.isFolder(path)) fail('ERR_FILESYSTEM_CANNOT_WRITE_TO_FILE', `'${uriOf(path)}' is a directory`)
    if (!this.isFolder(parentOf(path))) fail('ERR_FILESYSTEM_CANNOT_WRITE_TO_FILE', `File '${uriOf(path)}' is not writable, because its directory doesn’t exist`)
    put(path, bytes)
  },
  makeFolder(path, { all = false } = {}) {
    if (!all && !this.isFolder(parentOf(path))) fail('ERR_FILESYSTEM_CANNOT_CREATE_DIRECTORY', `Directory '${uriOf(path)}' could not be created, because the one it is in doesn’t exist`)
    if (!nodes.has(path)) put(path)
  },
  remove(path) {
    const isFolder = this.isFolder(path)
    for (const one of [...below(path), path]) if (nodes.delete(one)) keep(one)
    changed('deleted', path, isFolder)
  },
  /** Copies or moves a file or a folder with everything in it. */
  copy(from, to, { move = false } = {}) {
    if (!nodes.has(from)) fail('ERR_FILESYSTEM_CANNOT_READ_FILE', `File '${uriOf(from)}' doesn’t exist`)
    if (!this.isFolder(parentOf(to))) fail('ERR_FILESYSTEM_CANNOT_WRITE_TO_FILE', `The directory of '${uriOf(to)}' doesn’t exist`)
    if (from === to) return
    for (const one of [from, ...below(from)]) put(to + one.slice(from.length), nodes.get(one).bytes)
    if (move) this.remove(from)
  },
}

const kinds = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', svg: 'image/svg+xml', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', caf: 'audio/x-caf', ogg: 'audio/ogg',
  pdf: 'application/pdf', json: 'application/json', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/html', htm: 'text/html', xml: 'application/xml', js: 'text/javascript', css: 'text/css', zip: 'application/zip', vcf: 'text/vcard', ics: 'text/calendar',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
export const typeOf = name => kinds[/\.(\w+)$/.exec(name)?.[1].toLowerCase()] ?? 'application/octet-stream'
export const endingOf = type => Object.keys(kinds).find(one => kinds[one] === type?.split(';')[0]) ?? 'bin'
export const newName = ending => `${newId()}.${ending}`

// A recording is called what the app calls it, but is always a WAV.
const isWave = bytes => bytes[0] === 82 && bytes[8] === 87 && bytes[9] === 65
export const blobOf = path => { const bytes = disk.read(path); return new Blob([bytes], { type: isWave(bytes) ? kinds.wav : typeOf(path) }) }
/** An address under which the browser itself can load a file, as long as the page is open. */
export function lend(uri) {
  const node = nodes.get(pathOf(uri))
  return isLeaf(node) ? (node.url ??= URL.createObjectURL(blobOf(pathOf(uri)))) : 'data:,'
}
// Some packages give paths without `file:`, which iOS understands too.
export const isFile = uri => typeof uri === 'string' && (/^(?:file:|(?:\/private)?\/var\/(?:mobile|containers)\/)/i.test(uri) || !!serverOf(uri))

/** What is at any address: a file, or something that is loaded. */
export async function load(uri, options) {
  if (isFile(uri) || uri.startsWith('/')) return { bytes: disk.read(pathOf(uri)), type: typeOf(uri), status: 200, headers: {} }
  const response = await window.fetch(uri, options)
  return { bytes: new Uint8Array(await response.arrayBuffer()), type: response.headers.get('content-type'), status: response.status, headers: Object.fromEntries(response.headers) }
}
/** Puts something in a folder of the phone under a name of its own, and gives back its address. */
export function add(folder, bytes, name) {
  const path = `${pathOf(folder)}/${name}`
  put(path, bytes)
  return uriOf(path)
}
export const addBlob = async (folder, blob, name) => add(folder, new Uint8Array(await blob.arrayBuffer()), name)

export const toText = bytes => new TextDecoder().decode(bytes)
export const toBytes = text => new TextEncoder().encode(text)
export function toBase64(bytes) {
  let text = ''
  for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768))
  return btoa(text)
}
export const fromBase64 = text => Uint8Array.from(atob(text.replace(/^data:[^,]*,/, '').replace(/\s/g, '').replaceAll('-', '+').replaceAll('_', '/')), one => one.charCodeAt(0))

/** MD5, which browsers don’t have, as text. */
export function md5(bytes) {
  const shifts = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  const padded = new Uint8Array((((bytes.length + 8) >> 6) + 1) << 6), view = new DataView(padded.buffer)
  padded.set(bytes)
  padded[bytes.length] = 128
  view.setUint32(padded.length - 8, bytes.length << 3, true)
  view.setUint32(padded.length - 4, bytes.length / 2 ** 29, true)
  let all = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let at = 0; at < padded.length; at += 64) {
    let [a, b, c, d] = all
    for (let i = 0; i < 64; i++) {
      const round = i >> 4
      const mixed = [(b & c) | (~b & d), (d & b) | (~d & c), b ^ c ^ d, c ^ (b | ~d)][round], word = [i, 5 * i + 1, 3 * i + 5, 7 * i][round] % 16
      const sum = (a + mixed + Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) + view.getUint32(at + word * 4, true)) | 0, by = shifts[round * 4 + (i % 4)]
      ;[a, d, c, b] = [d, c, b, (b + ((sum << by) | (sum >>> (32 - by)))) | 0]
    }
    all = [all[0] + a, all[1] + b, all[2] + c, all[3] + d].map(one => one | 0)
  }
  view.setInt32(0, all[0], true); view.setInt32(4, all[1], true); view.setInt32(8, all[2], true); view.setInt32(12, all[3], true)
  return [...padded.subarray(0, 16)].map(one => one.toString(16).padStart(2, '0')).join('')
}

// From here on the page itself knows the disk's addresses, wherever an app or a package uses one.
const { fetch: ask, FormData: { prototype: form } } = window
window.fetch = Object.assign((input, options) => {
  const uri = typeof input === 'string' ? input : input?.url ?? input?.href, body = options?.body
  // Expo's own files can be sent as they are.
  if (isFile(body?.uri) && !(body instanceof Blob)) options = { ...options, body: blobOf(pathOf(body.uri)) }
  if (!isFile(uri)) return ask(input, options)
  if (disk.isFile(pathOf(uri))) return ask(lend(uri), serverOf(uri) ? undefined : options)
  return serverOf(uri) ? Promise.resolve(new Response('', { status: 404 })) : Promise.reject(new TypeError('Network request failed'))
}, ask)
const { open: openRequest } = XMLHttpRequest.prototype
XMLHttpRequest.prototype.open = function (method, uri, ...rest) { openRequest.call(this, method, isFile(uri) ? lend(uri) : uri, ...rest) }
for (const { prototype } of [HTMLImageElement, HTMLMediaElement, HTMLSourceElement, HTMLIFrameElement, SVGImageElement]) {
  const set = prototype.setAttribute, setIn = prototype.setAttributeNS, src = Object.getOwnPropertyDescriptor(prototype, 'src')
  prototype.setAttribute = function (name, value) { set.call(this, name, isFile(value) ? lend(value) : value) }
  prototype.setAttributeNS = function (space, name, value) { setIn.call(this, space, name, isFile(value) ? lend(value) : value) }
  if (src) Object.defineProperty(prototype, 'src', { ...src, set(value) { src.set.call(this, isFile(value) ? lend(value) : value) } })
}
// React Native's pictures are backgrounds.
const fill = element => {
  const picture = element.style?.backgroundImage
  if (picture && /file:|\/var\/(?:mobile|containers)\//.test(picture)) element.style.backgroundImage = picture.replace(/url\((["']?)((?:file:|(?:\/private)?\/var\/(?:mobile|containers)\/).*?)\1\)/gi, (_, quote, uri) => `url("${lend(uri)}")`)
}
new MutationObserver(changes => {
  for (const { target, addedNodes } of changes) {
    fill(target)
    for (const node of addedNodes) if (node.nodeType === 1) for (const one of [node, ...node.querySelectorAll('[style*="file:"], [style*="/var/mobile/"], [style*="/var/containers/"]')]) fill(one)
  }
}).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] })

// A file in a form is an object with its address there.
const { append } = form
form.append = function (name, value, ...rest) {
  if (typeof value?.uri !== 'string' || value instanceof Blob) return append.call(this, name, value, ...rest)
  let blob
  if (isFile(value.uri)) blob = disk.isFile(pathOf(value.uri)) ? blobOf(pathOf(value.uri)) : new Blob([])
  else blob = new Blob([loadNow(value.uri)])
  append.call(this, name, new Blob([blob], { type: value.type ?? blob.type }), value.name ?? value.uri.split('/').pop())
}
