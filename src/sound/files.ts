import { AlacDecoder } from './alac.ts'
import { encodeFlac, type Samples } from './flac.ts'

/** What an app is told about a sound before it is decoded. */
export interface Sound { rate: number, channels: number, frames: number, skip?: number }

export const soundKinds = new Set(['.wav', '.caf', '.aif', '.aiff', '.aifc', '.m4a', '.mp3', '.flac'])

/** Reads a sound's length, and rewrites it as FLAC when browsers can't play it. */
export function readSound(data: Buffer): { sound: Sound, converted?: Uint8Array } {
  const kind = data.toString('latin1', 0, 4)
  if (kind === 'RIFF') return { sound: wav(data) }
  if (kind === 'caff') return convert(caf(data))
  if (kind === 'FORM') return convert(aiff(data))
  if (kind === 'fLaC') return { sound: { rate: data.readUIntBE(18, 3) >> 4, channels: (data[20]! >> 1 & 7) + 1, frames: (data[21]! & 15) * 2 ** 32 + data.readUInt32BE(22) } }
  if (data.toString('latin1', 4, 8) === 'ftyp') return mp4(data)
  if (kind.startsWith('ID3') || data[0] === 0xff) return { sound: mp3(data) }
  throw new Error('an unknown kind of file')
}

const convert = (samples: Samples) => ({
  sound: { rate: samples.rate, channels: samples.channels.length, frames: samples.channels[0]!.length }, converted: encodeFlac(samples),
})

function wav(data: Buffer): Sound {
  let rate = 0, channels = 0, size = 0
  for (let at = 12; at + 8 <= data.length;) {
    const kind = data.toString('latin1', at, at + 4), length = data.readUInt32LE(at + 4)
    if (kind === 'fmt ') { channels = data.readUInt16LE(at + 10); rate = data.readUInt32LE(at + 12); size = data.readUInt16LE(at + 20) }
    if (kind === 'data') return { rate, channels, frames: Math.floor(Math.min(length, data.length - at - 8) / size) }
    at += 8 + length + (length & 1)
  }
  throw new Error('a file without sound')
}

/** Plain samples, one after the other. */
function pcm(data: Buffer, format: { rate: number, channels: number, depth: number, isLittle: boolean, isFloat?: boolean }): Samples {
  const { rate, channels, depth, isLittle, isFloat } = format, bytes = depth / 8
  if (isFloat ? depth !== 32 : ![8, 16, 24, 32].includes(depth)) throw new Error(`${depth}-bit samples`)
  const frames = Math.floor(data.length / bytes / channels), written = Math.min(depth, 24)
  const at = (offset: number) => {
    if (isFloat) return Math.round(Math.min(1 - 2 ** -23, Math.max(-1, isLittle ? data.readFloatLE(offset) : data.readFloatBE(offset))) * 2 ** 23)
    const value = isLittle ? data.readIntLE(offset, bytes) : data.readIntBE(offset, bytes)
    return depth === 32 ? value >> 8 : value
  }
  return { rate, depth: written, channels: Array.from({ length: channels }, (_, channel) =>
    Int32Array.from({ length: frames }, (_, frame) => at((frame * channels + channel) * bytes))) }
}

function alac(cookie: Uint8Array, packets: Uint8Array[], skip: number, frames: number | undefined): Samples {
  const decoder = new AlacDecoder(cookie), decoded = packets.map(packet => decoder.decode(packet))
  const channels = Array.from({ length: decoder.channels }, (_, channel) => {
    const all = new Int32Array(decoded.reduce((sum, part) => sum + part[0]!.length, 0))
    let at = 0
    for (const part of decoded) { all.set(part[channel]!, at); at += part[channel]!.length }
    return all.slice(skip, frames === undefined ? undefined : skip + frames)
  })
  return { rate: decoder.rate, depth: decoder.depth, channels }
}

function caf(data: Buffer): Samples {
  const chunks = new Map<string, Buffer>()
  for (let at = 8; at + 12 <= data.length;) {
    const size = Number(data.readBigInt64BE(at + 4)), end = size < 0 ? data.length : at + 12 + size
    chunks.set(data.toString('latin1', at, at + 4), data.subarray(at + 12, end))
    at = end
  }
  const about = chunks.get('desc'), sound = chunks.get('data')?.subarray(4)
  if (!about || !sound) throw new Error('a file without sound')
  const codec = about.toString('latin1', 8, 12), flags = about.readUInt32BE(12), packetBytes = about.readUInt32BE(16)
  if (codec === 'lpcm') {
    return pcm(sound, { rate: about.readDoubleBE(0), channels: about.readUInt32BE(24), depth: about.readUInt32BE(28), isFloat: (flags & 1) !== 0, isLittle: (flags & 2) !== 0 })
  }
  const cookie = chunks.get('kuki'), table = chunks.get('pakt')
  if (codec !== 'alac' || !cookie || !table) throw new Error(`${codec.trim()} sound in a CAF file`)
  const packets: Buffer[] = []
  for (let i = 0, at = 24, from = 0; i < Number(table.readBigInt64BE(0)); i++) {
    let size = packetBytes
    if (!size) for (let more = true; more;) { const byte = table[at++]!; size = size * 128 + (byte & 127); more = byte > 127 }
    packets.push(sound.subarray(from, from += size))
  }
  return alac(cookie, packets, table.readInt32BE(16), Number(table.readBigInt64BE(8)))
}

function aiff(data: Buffer): Samples {
  const chunks = new Map<string, Buffer>()
  for (let at = 12; at + 8 <= data.length;) {
    const size = data.readUInt32BE(at + 4)
    chunks.set(data.toString('latin1', at, at + 4), data.subarray(at + 8, at + 8 + size))
    at += 8 + size + (size & 1)
  }
  const about = chunks.get('COMM'), sound = chunks.get('SSND')?.subarray(8)
  if (!about || !sound) throw new Error('a file without sound')
  const codec = about.length > 18 ? about.toString('latin1', 18, 22) : 'NONE'
  if (!['NONE', 'twos', 'sowt', 'fl32', 'FL32'].includes(codec)) throw new Error(`${codec.trim()} sound in an AIFF file`)
  // An 80-bit number, of which sample rates only use the top.
  const rate = about.readUInt32BE(10) * 2 ** ((about.readUInt16BE(8) & 0x7fff) - 16383 - 31)
  return pcm(sound, { rate, channels: about.readUInt16BE(0), depth: Math.ceil(about.readUInt16BE(6) / 8) * 8, isLittle: codec === 'sowt', isFloat: /fl32/i.test(codec) })
}

function mp4(data: Buffer): { sound: Sound, converted?: Uint8Array } {
  const boxes = (from: Buffer): [string, Buffer][] => {
    const found: [string, Buffer][] = []
    for (let at = 0; at + 8 <= from.length;) {
      const short = from.readUInt32BE(at), size = short === 1 ? Number(from.readBigUInt64BE(at + 8)) : short || from.length - at
      if (size < 8) break
      found.push([from.toString('latin1', at + 4, at + 8), from.subarray(at + (short === 1 ? 16 : 8), at + size)])
      at += size
    }
    return found
  }
  const inside = (from: Buffer | undefined, ...path: string[]): Buffer | undefined =>
    path.reduce((box, name) => box && boxes(box).find(one => one[0] === name)?.[1], from)
  const track = boxes(inside(data, 'moov') ?? Buffer.alloc(0)).filter(one => one[0] === 'trak').map(one => one[1])
    .find(one => inside(one, 'mdia', 'hdlr')?.toString('latin1', 8, 12) === 'soun')
  const tables = inside(track, 'mdia', 'minf', 'stbl'), media = inside(track, 'mdia', 'mdhd')
  const kinds = inside(tables, 'stsd'), sizes = inside(tables, 'stsz'), groups = inside(tables, 'stsc'), times = inside(tables, 'stts')
  const offsets = inside(tables, 'stco'), longOffsets = inside(tables, 'co64')
  if (!track || !media || !kinds || !sizes || !groups || !times || !(offsets || longOffsets)) throw new Error('a file without sound')
  const entry = kinds.subarray(8), codec = entry.toString('latin1', 4, 8), channels = entry.readUInt16BE(24)
  const isLong = media[0] === 1, scale = media.readUInt32BE(isLong ? 20 : 12)
  let total = 0
  for (let i = 0; i < times.readUInt32BE(4); i++) total += times.readUInt32BE(8 + i * 8) * times.readUInt32BE(12 + i * 8)

  // What an encoder put before the first sample is written in one of two places.
  let skip = 0, frames = total
  const edits = inside(track, 'edts', 'elst'), movie = inside(data, 'moov', 'mvhd')
  if (edits && movie && edits[0] === 0 && edits.readUInt32BE(4) === 1 && edits.readInt32BE(12) >= 0) {
    skip = edits.readInt32BE(12)
    frames = Math.min(total - skip, Math.round(edits.readUInt32BE(8) / movie.readUInt32BE(movie[0] === 1 ? 20 : 12) * scale))
  }
  const gapless = / 00000000 ([\dA-F]{8}) ([\dA-F]{8}) ([\dA-F]{16}) /.exec(data.toString('latin1'))
  if (gapless && Number.parseInt(gapless[3]!, 16)) { skip = Number.parseInt(gapless[1]!, 16); frames = Number.parseInt(gapless[3]!, 16) }

  if (codec === 'mp4a') return { sound: { rate: scale, channels, frames, ...(skip ? { skip } : {}) } }
  if (codec !== 'alac') throw new Error(`${codec.trim()} sound in an MP4 file`)
  const cookie = inside(entry.subarray(36, entry.readUInt32BE(0)), 'alac')
  if (!cookie) throw new Error('a damaged file')
  const packets: Buffer[] = [], chunkCount = (offsets ?? longOffsets)!.readUInt32BE(4), fixed = sizes.readUInt32BE(4)
  for (let chunk = 0, group = 0; chunk < chunkCount; chunk++) {
    while (group + 1 < groups.readUInt32BE(4) && groups.readUInt32BE(8 + (group + 1) * 12) <= chunk + 1) group++
    let at = offsets ? offsets.readUInt32BE(8 + chunk * 4) : Number(longOffsets!.readBigUInt64BE(8 + chunk * 8))
    for (let i = 0; i < groups.readUInt32BE(12 + group * 12) && packets.length < sizes.readUInt32BE(8); i++) {
      const size = fixed || sizes.readUInt32BE(12 + packets.length * 4)
      packets.push(data.subarray(at, at += size))
    }
  }
  return convert(alac(cookie.subarray(4), packets, skip, frames))
}

function mp3(data: Buffer): Sound {
  let at = data.toString('latin1', 0, 3) === 'ID3' ? 10 + data.subarray(6, 10).reduce((sum, byte) => sum * 128 + byte, 0) : 0
  const rates = [44_100, 48_000, 32_000], tables = [
    [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]]
  let frames = 0, rate = 0, channels = 0, skip = 0, padding = 0
  while (at + 4 <= data.length) {
    const head = data.readUInt32BE(at), version = head >>> 19 & 3, bitrate = head >>> 12 & 15, speed = head >>> 10 & 3
    if (head >>> 21 !== 0x7ff || (head >>> 17 & 3) !== 1 || version === 1 || !bitrate || bitrate === 15 || speed === 3) {
      if (rate) break
      at++
      continue
    }
    const isFirst = version === 3, count = isFirst ? 1152 : 576
    rate = rates[speed]! / (isFirst ? 1 : version === 2 ? 2 : 4)
    channels = (head >>> 6 & 3) === 3 ? 1 : 2
    const size = Math.floor(count / 8 * tables[isFirst ? 0 : 1]![bitrate]! * 1000 / rate) + (head >>> 9 & 1)
    const tag = frames ? -1 : data.subarray(at, at + size).findIndex((_, i, all) => /^(Xing|Info)$/.test(all.toString('latin1', i, i + 4)))
    if (tag >= 0) {
      // The first frame can hold notes instead of sound, with how much silence the encoder added.
      const flags = data.readUInt32BE(at + tag + 4), encoder = at + tag + 8 + (flags & 1 ? 4 : 0) + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0)
      if (/^(LAME|Lav[cf])/.test(data.toString('latin1', encoder, encoder + 4))) {
        const gaps = data.readUIntBE(encoder + 21, 3)
        skip = (gaps >> 12) + 529
        padding = Math.max(0, (gaps & 4095) - 529)
      }
    } else frames += count
    at += size
  }
  if (!frames) throw new Error('a file without sound')
  return { rate, channels, frames: frames - skip - padding, ...(skip ? { skip } : {}) }
}
