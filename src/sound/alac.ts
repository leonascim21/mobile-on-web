// Apple Lossless, from the description in Apple's own open-source decoder (https://github.com/macosforge/alac).

/** Bits from the most significant one down. */
class Bits {
  position = 0
  readonly bytes: Uint8Array
  constructor(bytes: Uint8Array) { this.bytes = bytes }

  /** Up to 25 bits, without moving on. Past the end there are zeros. */
  peek(count: number): number {
    if (!count) return 0
    const { bytes, position } = this, at = position >> 3
    const word = ((bytes[at] ?? 0) << 24 | (bytes[at + 1] ?? 0) << 16 | (bytes[at + 2] ?? 0) << 8 | (bytes[at + 3] ?? 0)) << (position & 7)
    return word >>> (32 - count)
  }

  read(count: number): number {
    if (count > 25) return this.read(count - 16) * 0x1_0000 + this.read(16)
    const value = this.peek(count)
    this.position += count
    return value
  }

  signed(count: number): number {
    const value = this.read(count)
    return value >= 2 ** (count - 1) ? value - 2 ** count : value
  }

  get isPastEnd() { return this.position > this.bytes.length * 8 }
}

interface Predictor { isTwice: boolean, shift: number, factor: number, coefficients: Int16Array }

export class AlacDecoder {
  readonly depth: number
  readonly channels: number
  readonly rate: number
  readonly framesPerPacket: number
  private history: number
  private mean: number
  private limit: number

  constructor(cookie: Uint8Array) {
    // In a CAF file the settings can be wrapped the way old QuickTime files did it.
    const text = Buffer.from(cookie).toString('latin1')
    const start = text.startsWith('frma', 4) ? 24 : 0
    const view = new DataView(cookie.buffer, cookie.byteOffset + start, 24)
    this.framesPerPacket = view.getUint32(0)
    this.depth = view.getUint8(5)
    this.history = view.getUint8(6)
    this.mean = view.getUint8(7)
    this.limit = view.getUint8(8)
    this.channels = view.getUint8(9)
    this.rate = view.getUint32(20)
    if (this.channels > 2) throw new Error('more than two channels')
    if (![16, 20, 24].includes(this.depth)) throw new Error(`${this.depth}-bit samples`)
  }

  /** One packet, as samples for each channel. */
  decode(packet: Uint8Array): Int32Array[] {
    const bits = new Bits(packet)
    for (;;) {
      const kind = bits.read(3)
      if (kind === 0 || kind === 1 || kind === 3) return this.element(bits, kind === 1 ? 2 : 1)
      if (kind === 6) {
        let count = bits.read(4)
        if (count === 15) count += bits.read(8) - 1
        bits.position += count * 8
      } else throw new Error('an unknown kind of packet')
    }
  }

  private element(bits: Bits, channels: number): Int32Array[] {
    bits.position += 16
    const isPartial = bits.read(1), lowBytes = bits.read(2), isRaw = bits.read(1)
    const frames = isPartial ? bits.read(32) : this.framesPerPacket
    if (frames > this.framesPerPacket) throw new Error('a damaged packet')
    const output = Array.from({ length: channels }, () => new Int32Array(frames))
    if (isRaw) {
      for (let i = 0; i < frames; i++) for (const samples of output) samples[i] = bits.signed(this.depth)
    } else {
      const lowBits = lowBytes * 8, width = this.depth - lowBits + channels - 1
      const mixShift = bits.read(8), mix = bits.signed(8)
      const predictors = output.map((): Predictor => {
        const isTwice = bits.read(4) !== 0, shift = bits.read(4), factor = bits.read(3), order = bits.read(5)
        return { isTwice, shift, factor, coefficients: Int16Array.from({ length: order }, () => bits.signed(16)) }
      })
      const low = new Bits(bits.bytes)
      low.position = bits.position
      bits.position += frames * channels * lowBits
      output.forEach((samples, index) => {
        const { isTwice, shift, factor, coefficients } = predictors[index]!
        this.residuals(bits, samples, width, Math.floor(this.history * factor / 4))
        if (isTwice) predict(samples, new Int16Array(31), width, 0)
        predict(samples, coefficients, width, shift)
      })
      const [left, right] = output
      if (right && mix) {
        for (let i = 0; i < frames; i++) {
          const difference = right[i]!
          left![i] = left![i]! + difference - (Math.imul(mix, difference) >> mixShift)
          right[i] = left![i]! - difference
        }
      }
      if (lowBits) for (let i = 0; i < frames; i++) for (const samples of output) samples[i] = samples[i]! << lowBits | low.read(lowBits)
    }
    if (bits.isPastEnd) throw new Error('a damaged packet')
    return output
  }

  /** The adaptive Golomb code: numbers near what was seen lately are short, and runs of zeros shorter still. */
  private residuals(bits: Bits, output: Int32Array, width: number, history: number) {
    const code = (k: number, mask: number, escape: number) => {
      const ones = Math.clz32(~(bits.peek(9) << 23))
      if (ones >= 9) {
        bits.position += 9
        return bits.read(escape)
      }
      bits.position += ones + 1
      const rest = bits.peek(k)
      bits.position += rest >= 2 ? k : k - 1
      return ones * mask + (rest >= 2 ? rest - 1 : 0)
    }
    let mean = this.mean, afterZeros = 0
    for (let i = 0; i < output.length;) {
      const k = Math.min(31 - Math.clz32((mean >> 9) + 3), this.limit)
      const value = code(k, 2 ** k - 1, width) + afterZeros
      output[i++] = value & 1 ? -((value + 1) / 2) : value / 2
      mean = value - afterZeros > 0xffff ? 0xffff : history * value + mean - (history * mean >> 9)
      afterZeros = 0
      if (mean * 4 < 512 && i < output.length) {
        const k = Math.clz32(mean) - 24 + (mean + 16 >> 6)
        const zeros = code(k, (2 ** k - 1) & (2 ** this.limit - 1), 16)
        i += zeros
        afterZeros = zeros >= 0xffff ? 0 : 1
        mean = 0
      }
    }
  }
}

/** Turns differences into samples in place. The coefficients learn from every sample. */
function predict(samples: Int32Array, coefficients: Int16Array, width: number, shift: number) {
  const order = coefficients.length, spare = 32 - width
  if (!order) return
  const isPlain = order === 31, half = 1 << shift - 1
  for (let i = 1; i < samples.length; i++) {
    if (isPlain || i <= order) {
      samples[i] = samples[i]! + samples[i - 1]! << spare >> spare
      continue
    }
    const base = samples[i - order - 1]!, difference = samples[i]!
    let sum = 0
    for (let k = 0; k < order; k++) sum = sum + Math.imul(coefficients[k]!, samples[i - 1 - k]! - base) | 0
    samples[i] = difference + base + (sum + half >> shift) << spare >> spare
    const sign = Math.sign(difference)
    let left = Math.abs(difference)
    for (let k = order - 1; k >= 0 && left > 0; k--) {
      const distance = base - samples[i - 1 - k]!
      coefficients[k] = coefficients[k]! - sign * Math.sign(distance)
      // Rounded down on the side the difference is on, as the reference does.
      left -= (order - k) * (sign > 0 ? Math.abs(distance) >> shift : -(-Math.abs(distance) >> shift))
    }
  }
}
