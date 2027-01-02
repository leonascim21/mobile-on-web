// A world for maps without a server. Far away it has the real coasts and borders. Close to it, streets, blocks, parks and water are
// made up from nothing but where they are: the same place always looks the same, and what is next to it fits.
import { cities } from './places'
import land from './land.json'

/** The world as a square from 0 to 1, as web maps have it. */
export const project = ({ latitude, longitude }) => { const sine = Math.sin(Math.min(Math.max(latitude, -85.05), 85.05) * Math.PI / 180); return [(longitude + 180) / 360, 0.5 - Math.atanh(sine) / (2 * Math.PI)] }
export const unproject = (x, y) => ({ latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI, longitude: (((x % 1) + 1) % 1) * 360 - 180 })
/** Points at zoom 0 for the whole world. */
export const side = 256

/** A number from 0 to 1 that only depends on these. */
export function chance(x, y = 0, kind = 0) {
  let sum = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(kind, 2147483647 - 1000003 * 7) | 0
  sum = Math.imul(sum ^ sum >>> 13, 1274126177)
  sum = Math.imul(sum ^ sum >>> 16, 2246822519 | 0)
  return ((sum ^ sum >>> 15) >>> 0) / 4294967296
}
/** The same, going smoothly from one whole place to the next. */
export function noise(x, y, kind = 0) {
  const left = Math.floor(x), top = Math.floor(y), a = x - left, b = y - top, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
  const over = chance(left, top, kind) * (1 - u) + chance(left + 1, top, kind) * u, under = chance(left, top + 1, kind) * (1 - u) + chance(left + 1, top + 1, kind) * u
  return over * (1 - v) + under * v
}
const rough = (x, y, kind) => noise(x, y, kind) * 0.62 + noise(x * 2.3, y * 2.3, kind + 1) * 0.28 + noise(x * 5.1, y * 5.1, kind + 2) * 0.1

/** How many districts are next to each other around the world. Each is about two kilometres wide, and main roads go between them. */
const count = 2 ** 14
/** Where a place among the districts really is, so that no road is straight for long. */
export function bend(u, v) {
  return [u + 0.84 * (noise(u * 0.37, v * 0.37, 11) - 0.5) + 0.12 * (noise(u * 1.3, v * 1.3, 13) - 0.5), v + 0.84 * (noise(u * 0.37, v * 0.37, 12) - 0.5) + 0.12 * (noise(u * 1.3, v * 1.3, 14) - 0.5)]
}

function decode(text) {
  const start = 35, letters = 91
  return text.split('\n').map(line => {
    const points = []
    let at = 0, x = 0, y = 0
    const step = () => {
      if (line[at] !== '~') return line.charCodeAt(at++) - start - 45
      const value = [1, 2, 3].reduce((sum, place) => sum + (line.charCodeAt(at + place) - start) * letters ** (place - 1), 0)
      at += 4
      return value - 8000
    }
    // On over the date line, in place of back around the whole world.
    while (at < line.length) { const far = step(); points.push([(x += Math.abs(far) > 3600 ? far - Math.sign(far) * 7200 : far) * 0.05, (y += step()) * 0.05]) }
    return points
  })
}
let whole
/** The coasts as rings, the borders as lines and the names of countries. */
export function earth() {
  if (whole) return whole
  const coasts = decode(land.land).flatMap(points => {
    const from = points[0][0], to = points.at(-1)[0]
    // The one around the pole has no end, so it gets its edge there.
    if (Math.abs(to - from) > 300) points.push([to, -90], [from, -90])
    return [-360, 0, 360].map(shift => points.map(([x, y]) => [x + shift, y])).filter(all => all.some(one => one[0] > -180) && all.some(one => one[0] < 180))
  }).map(points => ({ points, left: Math.min(...points.map(one => one[0])), right: Math.max(...points.map(one => one[0])), low: Math.min(...points.map(one => one[1])), high: Math.max(...points.map(one => one[1])) }))
  return whole = { coasts, borders: decode(land.borders), names: land.names.map(([name, longitude, latitude, size]) => ({ name, latitude, longitude, size })) }
}
export function isLand(longitude, latitude) {
  let inside = false
  for (const { points, left, right, low, high } of earth().coasts) {
    if (longitude < left || longitude > right || latitude < low || latitude > high) continue
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [x, y] = points[i], [lastX, lastY] = points[j]
      if ((y > latitude) !== (lastY > latitude) && longitude < (lastX - x) * (latitude - y) / (lastY - y) + x) inside = !inside
    }
  }
  return inside
}

/**
 * How far out at sea a place in a box is, in degrees of latitude, or how far it is from there if that is less than 0. `known` are
 * places that are surely on land, such as where an app opens its map. Nothing if there is no sea near the box.
 */
export function seaNear(box, known = []) {
  const near = 1.2, middle = [(box.left + box.right) / 2, (box.low + box.high) / 2], wide = Math.cos(middle[1] * Math.PI / 180), lines = []
  for (const { points, left, right, low, high } of earth().coasts) {
    if (left > box.right + near || right < box.left - near || low > box.high + near || high < box.low - near) continue
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1], [nextX, nextY] = points[i]
      if (Math.max(x, nextX) > box.left - near && Math.min(x, nextX) < box.right + near && Math.max(y, nextY) > box.low - near && Math.min(y, nextY) < box.high + near) lines.push([x * wide, y, (nextX - x) * wide, nextY - y])
    }
  }
  const dry = [...cities, ...known].filter(one => Math.abs(one.longitude - middle[0]) < 2 && Math.abs(one.latitude - middle[1]) < 2)
  if (!lines.length && isLand(...middle)) return
  return (longitude, latitude) => {
    const x = longitude * wide
    let far = near * near
    for (const [fromX, fromY, dx, dy] of lines) {
      const part = Math.min(Math.max(((x - fromX) * dx + (latitude - fromY) * dy) / (dx * dx + dy * dy || 1), 0), 1), a = x - fromX - part * dx, b = latitude - fromY - part * dy
      far = Math.min(far, a * a + b * b)
    }
    let out = (isLand(longitude, latitude) ? -1 : 1) * Math.sqrt(far) - 0.07
    for (const one of dry) out = Math.min(out, Math.hypot((one.longitude - longitude) * wide, one.latitude - latitude) - 0.18)
    return out + (rough(longitude * 14, latitude * 14, 51) - 0.5) * 0.12
  }
}

/** Rivers and lakes: more than 0 in one. A river gets narrow where there is little water around. */
const river = (u, v) => Math.min((noise(u / 23, v / 23, 33) - 0.4) * 0.12, 0.02) - Math.abs(noise(u / 15, v / 15, 21) * 0.78 + noise(u / 4.3, v / 4.3, 22) * 0.22 - 0.5)
const lake = (u, v) => (noise(u / 2.1, v / 2.1, 41) * 0.85 + noise(u * 1.7, v * 1.7, 42) * 0.15 - 0.92) * 0.3
export const waterAt = (u, v) => Math.max(river(u, v), lake(u, v))
/** The same for large parks and woods. */
export const woodAt = (u, v) => noise(u / 1.9, v / 1.9, 61) * 0.8 + noise(u * 1.4, v * 1.4, 62) * 0.2 - 0.77

/** What one district has: its streets, as parts of its width and height, the blocks that are a park, and which of its four sides are roads. */
export function district(i, j) {
  const columns = 6 + Math.floor(chance(i, j, 1) * 6), rows = 7 + Math.floor(chance(i, j, 2) * 7)
  const lines = (count, kind) => Array.from({ length: count + 1 }, (_, line) => (line === 0 ? 0 : line === count ? 1 : (line + (chance(i * 31 + line, j, kind) - 0.5) * 0.45) / count))
  const parks = []
  for (let one = 0; one < 2; one++) if (chance(i, j, 5 + one) < 0.42) {
    const wide = 1 + Math.floor(chance(i, j, 7 + one) * 3), tall = 1 + Math.floor(chance(i, j, 9 + one) * 3), left = Math.floor(chance(i, j, 11 + one) * (columns - wide + 1)), top = Math.floor(chance(i, j, 13 + one) * (rows - tall + 1))
    parks.push({ left, top, right: left + wide, bottom: top + tall })
  }
  return { columns, rows, across: lines(columns, 3), down: lines(rows, 4), parks }
}
/** Every few districts one line of roads is a motorway, and a few of the others are only streets. */
export const isMotorway = (line, isDown) => line === Math.floor(line / 6) * 6 + Math.floor(chance(Math.floor(line / 6), isDown ? 1 : 0, 71) * 5)
export const isMain = (i, j, isDown) => chance(i, j, isDown ? 73 : 74) < 0.72
export { count as districts }

/** The sides of everything in a field of numbers that is more than 0: `add` gets the corners of one piece after the other. */
export function pieces(at, size, add) {
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], values = corners.map(([x, y]) => at[y * (size + 1) + x])
    if (values.every(one => one <= 0)) continue
    const piece = []
    for (let corner = 0; corner < 4; corner++) {
      const next = (corner + 1) % 4, [fromX, fromY] = corners[corner], [toX, toY] = corners[next], from = values[corner], to = values[next]
      if (from > 0) piece.push([fromX, fromY])
      if ((from > 0) !== (to > 0)) { const part = from / (from - to); piece.push([fromX + (toX - fromX) * part, fromY + (toY - fromY) * part]) }
    }
    add(piece)
  }
}
