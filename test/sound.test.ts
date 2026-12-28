import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { encodeFlac } from '../src/sound/flac.ts'
import { readSound } from '../src/sound/files.ts'

const sample = (name: string) => readFileSync(new URL(`../fixtures/sounds/${name}`, import.meta.url))

/** Reads back what the encoder writes, and no more of FLAC than that. */
function decodeFlac(data: Uint8Array) {
  let at = 0
  const bit = () => data[at >> 3]! >> 7 - (at++ & 7) & 1
  const read = (count: number) => { let value = 0; while (count--) value = value * 2 + bit(); return value }
  const signed = (count: number) => { const value = read(count); return value >= 2 ** (count - 1) ? value - 2 ** count : value }
  expect(read(32)).toBe(0x664c6143)
  read(32 + 80)
  const rate = read(20), count = read(3) + 1, depth = read(5) + 1, total = read(36)
  read(128)
  const channels = Array.from({ length: count }, (): number[] => [])
  while (channels[0]!.length < total) {
    expect(read(16)).toBe(0xfff8)
    read(8)
    const layout = read(4)
    read(4)
    for (let first = read(8); first & 0x40; first = first << 1 & 0xff) read(8)
    const length = read(16) + 1
    read(8)
    const parts = channels.map((_, index) => {
      const width = depth + (layout === 10 && index ? 1 : 0), kind = read(8) >> 1
      if (!kind) return new Array<number>(length).fill(signed(width))
      const order = kind - 8, samples = Array.from({ length: order }, () => signed(width))
      expect(read(2)).toBe(1)
      const splits = read(4)
      for (let part = 0; part < 1 << splits; part++) {
        const rice = read(5)
        for (let i = part ? 0 : order; i < length >> splits; i++) {
          let high = 0
          while (!bit()) high++
          const value = high * 2 ** rice + read(rice)
          samples.push(value % 2 ? -(value + 1) / 2 : value / 2)
        }
      }
      const weights = [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]][order]!
      for (let i = order; i < length; i++) samples[i] = weights.reduce((sum, weight, k) => sum + weight * samples[i - 1 - k]!, samples[i]!)
      return samples
    })
    at = Math.ceil(at / 8) * 8 + 16
    parts[0]!.forEach((value, i) => {
      const other = parts[1]?.[i] ?? 0, sum = value * 2 + (other & 1)
      channels[0]!.push(layout === 10 ? (sum + other) / 2 : value)
      channels[1]?.push(layout === 10 ? (sum - other) / 2 : other)
    })
  }
  return { rate, depth, channels }
}

function wavSamples(name: string) {
  const data = sample(name), depth = data.readUInt16LE(34), bytes = depth / 8, start = data.indexOf('data') + 8
  const frames = data.readUInt32LE(start - 4) / bytes / 2
  return [0, 1].map(channel => Array.from({ length: frames }, (_, i) => data.readIntLE(start + (i * 2 + channel) * bytes, bytes)))
}

test.each([['alac.m4a', 'pcm.wav', 16], ['alac.caf', 'pcm.wav', 16], ['pcm.caf', 'pcm.wav', 16], ['pcm.aiff', 'pcm.wav', 16], ['alac24.m4a', 'pcm24.wav', 24]])(
  'keeps every sample of %s', (name, plain, depth) => {
    const { sound, converted } = readSound(sample(name)), wanted = wavSamples(plain)
    expect(sound).toEqual({ rate: 22_050, channels: 2, frames: wanted[0]!.length })
    const decoded = decodeFlac(converted!)
    expect([decoded.rate, decoded.depth]).toEqual([22_050, depth])
    expect(decoded.channels).toEqual(wanted)
  })

test('keeps loud, silent and very short sound too', () => {
  const loud = Int32Array.from({ length: 5000 }, (_, i) => (i % 3 ? 32_767 : -32_768)), silent = new Int32Array(5000)
  for (const channels of [[loud], [loud, silent], [silent, loud], [loud, loud.map(value => -value - 1)], [Int32Array.of(7)]]) {
    expect(decodeFlac(encodeFlac({ rate: 48_000, depth: 16, channels })).channels).toEqual(channels.map(one => [...one]))
  }
})

test('leaves what browsers can play alone, and knows its length', () => {
  const frames = wavSamples('pcm.wav')[0]!.length
  expect(readSound(sample('pcm.wav'))).toEqual({ sound: { rate: 22_050, channels: 2, frames } })
  expect(readSound(sample('aac.m4a'))).toEqual({ sound: { rate: 22_050, channels: 2, frames, skip: 1024 } })
  const { sound, converted } = readSound(sample('mp3.mp3'))
  expect(converted).toBeUndefined()
  expect(sound).toMatchObject({ rate: 22_050, channels: 2, frames })
})

test('says what it can’t read', () => {
  expect(() => readSound(Buffer.from('not a sound at all'))).toThrow('an unknown kind of file')
})
