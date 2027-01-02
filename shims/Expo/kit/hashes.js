// The few letters or bytes that say what a picture looks like when it is very blurred: BlurHash and ThumbHash. Nothing of a page in it.
const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'
const number = text => [...text].reduce((sum, one) => sum * 83 + digits.indexOf(one), 0)
const text = (value, length) => Array.from({ length }, (_, index) => digits[Math.floor(value / 83 ** (length - 1 - index)) % 83]).join('')
const toLight = value => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)
const fromLight = value => { const one = Math.max(0, Math.min(1, value)); return Math.round((one <= 0.0031308 ? one * 12.92 : 1.055 * one ** (1 / 2.4) - 0.055) * 255) }
const power = (value, by) => Math.sign(value) * Math.abs(value) ** by

export const isBlurhash = hash => typeof hash === 'string' && hash.length >= 6 && [...hash].every(one => digits.includes(one)) && hash.length === 4 + 2 * (number(hash[0]) % 9 + 1) * (Math.floor(number(hash[0]) / 9) + 1)

/** The pixels of a BlurHash, four bytes each. */
export function fromBlurhash(hash, width, height, punch = 1) {
  const size = number(hash[0]), wide = size % 9 + 1, high = Math.floor(size / 9) + 1, most = (number(hash[1]) + 1) / 166 * punch, pixels = new Uint8ClampedArray(width * height * 4)
  const waves = Array.from({ length: wide * high }, (_, index) => {
    const value = number(index ? hash.slice(4 + index * 2, 6 + index * 2) : hash.slice(2, 6))
    return index ? [Math.floor(value / 361), Math.floor(value / 19) % 19, value % 19].map(one => power((one - 9) / 9, 2) * most) : [value >> 16, (value >> 8) & 255, value & 255].map(toLight)
  })
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sum = [0, 0, 0]
    for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
      const by = Math.cos(Math.PI * x * i / width) * Math.cos(Math.PI * y * j / height)
      for (let part = 0; part < 3; part++) sum[part] += waves[i + j * wide][part] * by
    }
    pixels.set([...sum.map(fromLight), 255], (x + y * width) * 4)
  }
  return pixels
}

export function toBlurhash(pixels, width, height, wide, high) {
  const waves = []
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
    const sum = [0, 0, 0], scale = (i || j ? 2 : 1) / (width * height)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const by = Math.cos(Math.PI * i * x / width) * Math.cos(Math.PI * j * y / height)
      for (let part = 0; part < 3; part++) sum[part] += by * toLight(pixels[(x + y * width) * 4 + part])
    }
    waves.push(sum.map(one => one * scale))
  }
  const [flat, ...rest] = waves, loudest = Math.max(0, ...rest.flat().map(Math.abs)), step = rest.length ? Math.max(0, Math.min(82, Math.floor(loudest * 166 - 0.5))) : 0, most = (step + 1) / 166
  const [r, g, b] = flat.map(fromLight)
  return text(wide - 1 + (high - 1) * 9, 1) + text(step, 1) + text((r << 16) + (g << 8) + b, 4) + rest.map(one => text(one.reduce((sum, part) => sum * 19 + Math.max(0, Math.min(18, Math.floor(power(part / most, 0.5) * 9 + 9.5))), 0), 2)).join('')
}

/** How many waves a side has: fewer for the shorter one. They are in the order of their size, and the last ones are left out. */
function wavesOf(wide, high) {
  const all = []
  for (let j = 0; j < high; j++) for (let i = j ? 0 : 1; i * high < wide * (high - j); i++) all.push([i, j])
  return all
}

/** What a ThumbHash has in its first bytes: light, the two colours, and how strong each is. */
function headOf(hash) {
  const first = hash[0] | (hash[1] << 8) | (hash[2] << 16), second = hash[3] | (hash[4] << 8), hasAlpha = first >> 23 === 1, isWide = second >> 15 === 1, other = second & 7, full = hasAlpha ? 5 : 7
  return { light: (first & 63) / 63, warm: ((first >> 6) & 63) / 31.5 - 1, pink: ((first >> 12) & 63) / 31.5 - 1, lightScale: ((first >> 18) & 31) / 31, hasAlpha, isWide, warmScale: ((second >> 3) & 63) / 63, pinkScale: ((second >> 9) & 63) / 63, wide: Math.max(3, isWide ? full : other), high: Math.max(3, isWide ? other : full) }
}
/** Width by height. */
export function shapeOfThumbhash(hash) { const { hasAlpha, isWide } = headOf(hash), other = hash[3] & 7, full = hasAlpha ? 5 : 7; return isWide ? full / other : other / full }

/** The pixels of a ThumbHash at the size it is meant for. */
export function fromThumbhash(hash) {
  const head = headOf(hash), { hasAlpha } = head, shape = shapeOfThumbhash(hash), width = Math.round(shape > 1 ? 32 : 32 * shape), height = Math.round(shape > 1 ? 32 / shape : 32), pixels = new Uint8ClampedArray(width * height * 4)
  let at = (hasAlpha ? 6 : 5) * 2
  const read = (waves, scale) => waves.map(([i, j]) => { const value = (hash[at >> 1] >> ((at++ & 1) << 2)) & 15; return [i, j, (value / 7.5 - 1) * scale] })
  const light = read(wavesOf(head.wide, head.high), head.lightScale), warm = read(wavesOf(3, 3), head.warmScale * 1.25), pink = read(wavesOf(3, 3), head.pinkScale * 1.25), alpha = hasAlpha ? read(wavesOf(5, 5), (hash[5] >> 4) / 15) : []
  const sum = (start, waves, x, y) => waves.reduce((all, [i, j, by]) => all + by * 2 * Math.cos(Math.PI / width * (x + 0.5) * i) * Math.cos(Math.PI / height * (y + 0.5) * j), start)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const l = sum(head.light, light, x, y), p = sum(head.warm, warm, x, y), q = sum(head.pink, pink, x, y), a = hasAlpha ? sum((hash[5] & 15) / 15, alpha, x, y) : 1, b = l - 2 / 3 * p, r = (3 * l - b + q) / 2
    pixels.set([r, r - q, b, a].map(one => one * 255), (x + y * width) * 4)
  }
  return { width, height, pixels }
}

/** `pixels` are of a picture of at most 100 by 100. */
export function toThumbhash(pixels, width, height) {
  const count = width * height, mean = [0, 0, 0, 0]
  for (let index = 0; index < count; index++) { const alpha = pixels[index * 4 + 3] / 255; for (let part = 0; part < 3; part++) mean[part] += alpha * pixels[index * 4 + part] / 255; mean[3] += alpha }
  for (let part = 0; part < 3; part++) if (mean[3]) mean[part] /= mean[3]
  const hasAlpha = mean[3] < count, most = hasAlpha ? 5 : 7, longest = Math.max(width, height), wide = Math.max(1, Math.round(most * width / longest)), high = Math.max(1, Math.round(most * height / longest)), planes = [0, 1, 2, 3].map(() => new Float64Array(count))
  for (let index = 0; index < count; index++) {
    const alpha = pixels[index * 4 + 3] / 255, [r, g, b] = [0, 1, 2].map(part => mean[part] * (1 - alpha) + alpha * pixels[index * 4 + part] / 255)
    planes[0][index] = (r + g + b) / 3; planes[1][index] = (r + g) / 2 - b; planes[2][index] = r - g; planes[3][index] = alpha
  }
  const measure = (plane, i, j) => { let sum = 0; for (let y = 0; y < height; y++) { const down = Math.cos(Math.PI / height * j * (y + 0.5)); for (let x = 0; x < width; x++) sum += plane[x + y * width] * down * Math.cos(Math.PI / width * i * (x + 0.5)) } return sum / count }
  const part = (plane, i, j) => { const waves = wavesOf(i, j).map(([a, b]) => measure(plane, a, b)), scale = Math.max(0, ...waves.map(Math.abs)); return { flat: measure(plane, 0, 0), scale, waves: waves.map(one => (scale ? 0.5 + 0.5 / scale * one : 0.5)) } }
  const light = part(planes[0], Math.max(3, wide), Math.max(3, high)), warm = part(planes[1], 3, 3), pink = part(planes[2], 3, 3), alpha = hasAlpha && part(planes[3], 5, 5), isWide = width > height
  const first = Math.round(63 * light.flat) | (Math.round(31.5 + 31.5 * warm.flat) << 6) | (Math.round(31.5 + 31.5 * pink.flat) << 12) | (Math.round(31 * light.scale) << 18) | (hasAlpha ? 1 << 23 : 0), second = (isWide ? high : wide) | (Math.round(63 * warm.scale) << 3) | (Math.round(63 * pink.scale) << 9) | (isWide ? 1 << 15 : 0)
  const hash = [first & 255, (first >> 8) & 255, (first >> 16) & 255, second & 255, second >> 8, ...alpha ? [Math.round(15 * alpha.flat) | (Math.round(15 * alpha.scale) << 4)] : []], start = hash.length
  ;[light, warm, pink, alpha].flatMap(one => (one ? one.waves : [])).forEach((one, index) => { hash[start + (index >> 1)] |= Math.round(15 * one) << ((index & 1) << 2) })
  return Uint8Array.from(hash)
}
