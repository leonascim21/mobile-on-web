import { createHash } from 'node:crypto'

export interface Samples { rate: number, depth: number, channels: Int32Array[] }

class Writer {
  bytes: number[] = []
  private held = 0
  private count = 0
  write(value: number, bits: number) {
    for (let left = bits; left > 0;) {
      const take = Math.min(left, 8 - this.count)
      this.held = this.held << take | Math.floor(value / 2 ** (left - take)) & 2 ** take - 1
      this.count += take
      left -= take
      if (this.count === 8) { this.bytes.push(this.held); this.held = 0; this.count = 0 }
    }
  }
  align() { if (this.count) this.write(0, 8 - this.count) }
}

const table = (width: number, polynomial: number) => Uint16Array.from({ length: 256 }, (_, byte) => {
  let value = byte << width - 8
  for (let i = 0; i < 8; i++) value = value & 1 << width - 1 ? value << 1 ^ polynomial : value << 1
  return value & 2 ** width - 1
})
const table8 = table(8, 0x07), table16 = table(16, 0x8005)
const check8 = (bytes: number[]) => bytes.reduce((sum, byte) => table8[sum ^ byte]!, 0)
const check16 = (bytes: number[]) => bytes.reduce((sum, byte) => (sum << 8 ^ table16[sum >> 8 ^ byte]!) & 0xffff, 0)

const block = 4096

/** The cheapest way to write one channel: every sample as what a simple curve through the last ones leaves over. */
function plan(samples: Int32Array) {
  let residual = Float64Array.from(samples), best: { order: number, rice: number, residual: Float64Array, cost: number } | undefined
  for (let order = 0; order <= 4 && order < samples.length; order++) {
    if (order) residual = residual.map((value, i) => (i ? value - residual[i - 1]! : value))
    let sum = 0
    for (let i = order; i < samples.length; i++) sum += residual[i]! >= 0 ? 2 * residual[i]! : -2 * residual[i]! - 1
    const count = samples.length - order, rice = Math.min(30, Math.max(0, Math.floor(Math.log2(sum / count + 1))))
    const cost = sum / 2 ** rice + count * (rice + 1) + order * 24
    if (!best || cost < best.cost) best = { order, rice, residual, cost }
  }
  return best!
}

/** Rice's parameter for each sixteenth of a block, where the sound changes within it. */
function writeChannel(out: Writer, samples: Int32Array, depth: number) {
  if (samples.every(value => value === samples[0])) {
    out.write(0, 8)
    return out.write(samples[0]! + (samples[0]! < 0 ? 2 ** depth : 0), depth)
  }
  const { order, residual } = plan(samples)
  out.write(8 + order << 1, 8)
  for (let i = 0; i < order; i++) out.write(samples[i]! + (samples[i]! < 0 ? 2 ** depth : 0), depth)
  const splits = samples.length === block ? 4 : 0, size = samples.length >> splits
  out.write(1, 2)
  out.write(splits, 4)
  for (let part = 0; part < 1 << splits; part++) {
    const from = part ? part * size : order, to = (part + 1) * size
    let sum = 0
    for (let i = from; i < to; i++) sum += Math.abs(residual[i]!) * 2
    const rice = Math.min(30, Math.max(0, Math.floor(Math.log2(sum / Math.max(1, to - from) * 0.7 + 1))))
    out.write(rice, 5)
    for (let i = from; i < to; i++) {
      const value = residual[i]! >= 0 ? 2 * residual[i]! : -2 * residual[i]! - 1
      const high = Math.floor(value / 2 ** rice)
      out.write(0, high)
      out.write(1, 1)
      out.write(value % 2 ** rice, rice)
    }
  }
}

/** Writes FLAC, which browsers can play and which keeps every sample as it is. */
export function encodeFlac({ rate, depth, channels }: Samples): Uint8Array {
  const total = channels[0]!.length, out = new Writer()
  const width = Math.ceil(depth / 8), plain = Buffer.alloc(total * channels.length * width)
  for (let i = 0, at = 0; i < total; i++) for (const samples of channels) at = plain.writeIntLE(samples[i]!, at, width)
  out.write(0x664c6143, 32)
  out.write(0x80000022, 32)
  out.write(block, 16)
  out.write(block, 16)
  out.write(0, 48)
  out.write(rate, 20)
  out.write(channels.length - 1, 3)
  out.write(depth - 1, 5)
  out.write(total, 36)
  for (const byte of createHash('md5').update(plain).digest()) out.write(byte, 8)

  const chunks = [Uint8Array.from(out.bytes)]
  for (let start = 0, number = 0; start < total; start += block, number++) {
    const parts = channels.map(samples => samples.subarray(start, start + block)), length = parts[0]!.length
    const [left, right] = parts
    let isMixed = false
    if (left && right) {
      const middle = left.map((value, i) => value + right[i]! >> 1), side = left.map((value, i) => value - right[i]!)
      isMixed = plan(middle).cost + plan(side).cost < plan(left).cost + plan(right).cost
      if (isMixed) parts.splice(0, 2, middle, side)
    }
    const frame = new Writer()
    frame.write(0xfff8, 16)
    frame.write(7, 4)
    frame.write(0, 4)
    frame.write(isMixed ? 10 : channels.length - 1, 4)
    frame.write({ 8: 1, 16: 4, 20: 5, 24: 6 }[depth]!, 3)
    frame.write(0, 1)
    // The block's number, the way UTF-8 writes one.
    if (number < 0x80) frame.write(number, 8)
    else {
      const extra = number < 0x800 ? 1 : number < 0x1_0000 ? 2 : 3
      frame.write([0, 0xc0, 0xe0, 0xf0][extra]! | number >> 6 * extra, 8)
      for (let i = extra - 1; i >= 0; i--) frame.write(0x80 | number >> 6 * i & 63, 8)
    }
    frame.write(length - 1, 16)
    frame.write(check8(frame.bytes), 8)
    parts.forEach((samples, index) => writeChannel(frame, samples, depth + (isMixed && index ? 1 : 0)))
    frame.align()
    frame.write(check16(frame.bytes), 16)
    chunks.push(Uint8Array.from(frame.bytes))
  }
  return Buffer.concat(chunks)
}
