// Zip archives, read and written. The browser does the packing. Both ways to lock files with a password are here: the old one that
// every program knows, and AES.
import { join, random, same, utf8 } from '../crypto/bytes'
import { cipher } from '../crypto/cipher'
import { deriveNow, hmac } from '../crypto/hash'

const viewOf = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
const table = Uint32Array.from({ length: 256 }, (_, value) => { for (let i = 0; i < 8; i++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1; return value })
const next = (sum, byte) => table[(sum ^ byte) & 255] ^ (sum >>> 8)
export function checksum(bytes) { let sum = -1; for (const byte of bytes) sum = next(sum, byte); return ~sum >>> 0 }

/** The old way: three numbers that change with every byte. */
function scramble(bytes, password, isForth) {
  let a = 0x12345678, b = 0x23456789, c = 0x34567890
  const add = byte => { a = next(a, byte); b = (Math.imul((b + (a & 255)) | 0, 134775813) + 1) | 0; c = next(c, b >>> 24) }
  utf8(password).forEach(add)
  return bytes.map(byte => { const key = (c | 2) & 0xffff, other = byte ^ ((Math.imul(key, key ^ 1) >>> 8) & 255); add(isForth ? byte : other); return other })
}
const sizes = { 1: 16, 2: 24, 3: 32 }
function aesKeys(password, salt, size) { const all = deriveNow('sha1', utf8(password), salt, 1000, size * 2 + 2); return { key: all.slice(0, size), check: all.slice(size, size * 2), sign: all.slice(size * 2) } }
/** AES that counts from the other end than usual. */
function counted(key, bytes) {
  const counts = new Uint8Array(Math.ceil(bytes.length / 16) * 16), view = viewOf(counts), one = cipher(`aes-${key.length * 8}-ecb`, true, key, new Uint8Array())
  for (let at = 0; at < counts.length; at += 16) view.setUint32(at, at / 16 + 1, true)
  one.padding(false)
  const stream = one.update(counts)
  return bytes.map((byte, at) => byte ^ stream[at])
}

/** What is in an archive. Nothing is unpacked for that. */
export function entriesIn(bytes) {
  const view = viewOf(bytes)
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip archive')
  const entries = []
  let at = view.getUint32(end + 16, true)
  for (let left = view.getUint16(end + 10, true); left; left--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('damaged zip archive')
    const [flags, way, time, , sum] = [8, 10, 12, 14, 16].map((place, i) => (i === 4 ? view.getUint32(at + place, true) : view.getUint16(at + place, true))), [packed, size] = [20, 24].map(place => view.getUint32(at + place, true)), [name, extra, remark] = [28, 30, 32].map(place => view.getUint16(at + place, true)), mode = view.getUint32(at + 38, true) >>> 16
    const written = bytes.subarray(at + 46, at + 46 + name), more = bytes.subarray(at + 46 + name, at + 46 + name + extra)
    let path
    try { path = new TextDecoder('utf-8', { fatal: true }).decode(written) } catch { path = new TextDecoder('latin1').decode(written) }
    const entry = { path, size, packed, way, time, sum, flags, start: view.getUint32(at + 42, true), isFolder: /[/\\]$/.test(path), isLocked: !!(flags & 1), isLink: (mode & 0xf000) === 0xa000 && bytes[at + 5] === 3 }
    for (let place = 0; place + 4 <= more.length;) { const tag = more[place] | (more[place + 1] << 8), length = more[place + 2] | (more[place + 3] << 8); if (tag === 0x9901) Object.assign(entry, { aes: sizes[more[place + 8]], way: more[place + 9] | (more[place + 10] << 8), hasSum: more[place + 4] === 1 }); place += 4 + length }
    entries.push(entry)
    at += 46 + name + extra + remark
  }
  return entries
}
/** One file of an archive, unpacked. It fails if the password is wrong or the archive is damaged. */
export async function unpack(bytes, entry, password) {
  const view = viewOf(bytes), from = entry.start + 30 + view.getUint16(entry.start + 26, true) + view.getUint16(entry.start + 28, true)
  let data = bytes.slice(from, from + entry.packed)
  if (entry.isLocked) {
    if (!password) throw new Error('a password is needed')
    if (entry.aes) {
      const salt = data.slice(0, entry.aes / 2), { key, check, sign } = aesKeys(password, salt, entry.aes), locked = data.slice(salt.length + 2, -10)
      if (!same(data.slice(salt.length, salt.length + 2), sign) || !same(hmac('sha1', check, locked).slice(0, 10), data.slice(-10))) throw new Error('wrong password')
      data = counted(key, locked)
    } else {
      data = scramble(data, password, false)
      if (data[11] !== (entry.flags & 8 ? entry.time >> 8 : entry.sum >>> 24)) throw new Error('wrong password')
      data = data.slice(12)
    }
  }
  if (entry.way && entry.way !== 8) throw new Error('packed in a way that isn’t known')
  if (entry.way) data = await through(data, new DecompressionStream('deflate-raw'))
  if (data.length !== entry.size || (entry.hasSum !== false && checksum(data) !== entry.sum)) throw new Error('damaged zip archive')
  return data
}

const record = (...fields) => join(...fields.map(([value, size]) => { const bytes = new Uint8Array(size); for (let i = 0; i < size; i++) bytes[i] = value / 2 ** (8 * i); return bytes }))
/** `files` have a `path`, `bytes` unless they are folders, and the time of the last change. `told` is called after each. */
export async function pack(files, { level = -1, password, isAes, told = () => {} } = {}) {
  const parts = [], list = []
  let at = 0
  for (const { path, bytes: plain, modified } of files) {
    const bytes = plain ?? new Uint8Array(), name = utf8(path), sum = checksum(bytes), isLocked = !!password && !!plain, date = new Date(Math.max(modified ?? Date.now(), Date.UTC(1980, 0, 2)))
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1), day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
    let data = bytes, way = 0
    if (level !== 0 && bytes.length) { const smaller = await through(bytes, new CompressionStream('deflate-raw')); if (smaller.length < bytes.length) { data = smaller; way = 8 } }
    let extra = new Uint8Array(), shown = way
    if (isLocked && isAes) {
      const salt = random(16), { key, check, sign } = aesKeys(password, salt, 32), locked = counted(key, data)
      data = join(salt, sign, locked, hmac('sha1', check, locked).slice(0, 10))
      extra = record([0x9901, 2], [7, 2], [1, 2], [0x4541, 2], [3, 1], [way, 2])
      shown = 99
    } else if (isLocked) data = scramble(join(random(11), Uint8Array.of(sum >>> 24), data), password, true)
    // The name is in UTF-8, which has a flag of its own.
    const about = [[(isLocked ? 1 : 0) | 0x800, 2], [shown, 2], [time, 2], [day, 2], [sum, 4], [data.length, 4], [bytes.length, 4], [name.length, 2], [extra.length, 2]], needs = [isAes && isLocked ? 51 : 20, 2]
    const head = join(record([0x04034b50, 4], needs, ...about), name, extra)
    list.push(join(record([0x02014b50, 4], [0x31e, 2], needs, ...about, [0, 2], [0, 2], [0, 2], [(plain ? 0o100644 : 0o40755) * 65536 + (plain ? 0 : 16), 4], [at, 4]), name, extra))
    parts.push(head, data)
    at += head.length + data.length
    told(parts.length / 2)
  }
  const index = join(...list)
  return join(...parts, index, record([0x06054b50, 4], [0, 4], [files.length, 2], [files.length, 2], [index.length, 4], [at, 4], [0, 2]))
}
