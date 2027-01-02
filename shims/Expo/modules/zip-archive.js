// The native half of react-native-zip-archive, for the files on the demo's disk.
import { DeviceEventEmitter } from 'react-native'
import { bundle, disk, pathOf } from '../native/system/disk'
import { entriesIn, pack, unpack } from '../native/system/zip'
import { provide } from '../react-native/NativeModules'

const fail = (code, message) => { throw Object.assign(new Error(message), { code }) }
const tell = (progress, filePath = '') => DeviceEventEmitter.emit('zipArchiveProgressEvent', { progress, filePath })
let isCancelled, before = Promise.resolve()
const check = () => { if (isCancelled) fail('ERR_CANCELLED', 'Operation cancelled') }
/** One archive at a time, as on the phone. */
const inTurn = work => { isCancelled = false; return (before = before.catch(() => {}).then(work)) }
const inUtf8 = charset => { if (charset && charset.replace(/-/g, '').toLowerCase() !== 'utf8') fail('ERR_UNSUPPORTED', `charset '${charset}' is not supported on iOS (UTF-8 only)`) }

function open(path) {
  if (!disk.isFile(pathOf(path))) fail('ERR_FILE_NOT_FOUND', 'failed to open zip file')
  try { return entriesIn(disk.read(pathOf(path))) } catch { return undefined }
}
const plain = path => path.replace(/\\/g, '/').replace(/\/+$/, '')
const isWanted = (path, wanted) => !wanted?.length || wanted.some(one => one && (plain(path) === plain(one) || plain(path).startsWith(`${plain(one)}/`)))
async function extract(from, to, password, wanted) {
  const all = open(from) ?? fail('ERR_FILE_NOT_FOUND', 'failed to open zip file'), bytes = disk.read(pathOf(from)), target = pathOf(to)
  if (password && !all.some(one => one.isLocked)) fail('ERR_NOT_PASSWORD_PROTECTED', `Zip file: ${from} is not password protected`)
  tell(0)
  disk.makeFolder(target, { all: true })
  const entries = all.filter(one => one.path && !one.path.startsWith('__MACOSX/') && !one.isLink && isWanted(one.path, wanted)), size = entries.reduce((sum, one) => sum + one.size, 0) || 1
  if (wanted?.length && !entries.length) fail('ERR_INVALID_ARGS', 'None of the requested entries were found in the archive')
  // A name with a percent sign isn't an address.
  const places = entries.map(one => pathOf(`${target}/${plain(one.path)}`.replace(/%/g, '%25').replace(/[?#]/g, encodeURIComponent)))
  places.forEach((place, i) => { if (place !== target && !place.startsWith(`${target}/`)) fail('ERR_UNSAFE_PATH', `Found Zip Path Traversal Vulnerability with ${entries[i].path}`) })
  let done = 0
  try {
    for (const [i, entry] of entries.entries()) {
      check()
      if (entry.isFolder) disk.makeFolder(places[i], { all: true })
      else {
        const content = await unpack(bytes, entry, password).catch(() => fail(password ? 'ERR_WRONG_PASSWORD' : entry.isLocked ? 'ERR_UNZIP' : 'ERR_CORRUPT_ARCHIVE', password ? 'failed to extract zip entry (wrong password or corrupt archive)' : entry.isLocked ? 'failed to open file in zip archive' : 'failed to read zip entry'))
        check()
        disk.makeFolder(places[i].slice(0, places[i].lastIndexOf('/')), { all: true })
        disk.write(places[i], content)
      }
      tell((done += entry.size) / size, entry.path)
    }
  } catch (error) { tell(0); throw error }
  tell(1)
  return to
}

/** The files in folders with their names from there, and folders only if nothing is in them. */
function inside(folder, from = '') {
  return disk.list(folder).flatMap(path => {
    const name = `${from}${path.slice(path.lastIndexOf('/') + 1)}`, node = disk.get(path)
    if (node.bytes) return [{ path: name, bytes: node.bytes, modified: node.modified }]
    const more = inside(path, `${name}/`)
    return more.length ? more : [{ path: `${name}/`, modified: node.modified }]
  })
}
async function archive(from, to, options) {
  // Before version 8 there was no level, and other codes.
  const code = options.level === undefined ? 'zip_error' : 'ERR_ZIP'
  tell(0)
  const files = from.flatMap(path => { const place = pathOf(path), node = disk.get(place); return !node ? [undefined] : node.bytes ? [{ path: place.slice(place.lastIndexOf('/') + 1), bytes: node.bytes, modified: node.modified }] : inside(place) })
  if (files.includes(undefined)) { tell(1); fail(code, 'unable to zip') }
  const made = await pack(files, { ...options, told: count => { check(); tell(count / files.length) } })
  check()
  try { disk.write(pathOf(to), made) } catch { fail(code, 'unable to zip') }
  tell(1)
  return to
}
const isAes = type => !!type && type !== 'STANDARD'
/** Until version 8 all that went wrong with an archive had one code. */
const since8 = (isOld, work) => work.catch(error => { throw isOld ? Object.assign(new Error(error.message), { code: 'unzip_error' }) : error })

provide({
  RNZipArchive: {
    isPasswordProtected: path => inTurn(async () => disk.isFile(pathOf(path)) && !!open(path)?.some(one => one.isLocked)),
    async unzip(from, to, charset, entries) { const isOld = arguments.length < 4; if (!isOld) inUtf8(charset); return since8(isOld, inTurn(() => extract(from, to, undefined, entries))) },
    async unzipWithPassword(from, to, password, entries) { return since8(arguments.length < 4, inTurn(() => extract(from, to, password, entries))) },
    async listContents(path, charset) { inUtf8(charset); return inTurn(async () => (open(path) ?? fail('ERR_FILE_NOT_FOUND', 'failed to open zip file')).map(one => ({ path: one.path, size: one.size, compressedSize: one.packed, isDirectory: one.isFolder, isEncrypted: one.isLocked }))) },
    zipFolder: (from, to, level) => inTurn(() => archive([from], to, { level })), zipFiles: (from, to, level) => inTurn(() => archive(from, to, { level })),
    zipFolderWithPassword: (from, to, password, type, level) => inTurn(() => archive([from], to, { level, password, isAes: isAes(type) })), zipFilesWithPassword: (from, to, password, type, level) => inTurn(() => archive(from, to, { level, password, isAes: isAes(type) })),
    async getUncompressedSize(path, charset) { inUtf8(charset); const all = open(path) ?? fail('ERR_CORRUPT_ARCHIVE', 'Failed to get uncompressed size'); return all.reduce((sum, one) => sum + one.size, 0) },
    async unzipAssets(from, to) { const path = `${bundle}${from.replace(/^(?:\.\/)+|^\//, '')}`; if (!from || !disk.isFile(pathOf(path))) { tell(0); fail(from ? 'ERR_FILE_NOT_FOUND' : 'ERR_INVALID_ARGS', from ? `Asset file \`${from}\` could not be opened from the app bundle` : 'asset path must not be empty') } await inTurn(() => extract(path, to)); return to },
    async cancel() { isCancelled = true }, addListener() {}, removeListeners() {},
  },
})
