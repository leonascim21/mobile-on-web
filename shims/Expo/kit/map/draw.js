// Draws the made up world: the ground in squares that are kept, and the names over it each time.
import { bend, chance, district, districts, earth, isMain, isMotorway, noise, pieces, project, seaNear, side, unproject, waterAt, woodAt } from './world'
import { cities } from './places'
import { font } from '../style'

const light = {
  land: '#f7f3eb', far: '#f4f0e2', grass: '#dcecc6', street: '#fff', edge: '#e6e0d5', main: '#fff', mainEdge: '#d6cfc2', motorway: '#ffe08f', motorwayEdge: '#edc160', park: '#c9e9b4', water: '#a3dcf5', building: '#ece6dc', border: '#b3a7b0',
  text: '#6d685f', strong: '#3c3a36', halo: 'rgba(255,255,255,.92)', parkText: '#4c8739', waterText: '#3b87ad', badge: '#fff', badgeText: '#5b574f',
}
const dark = {
  land: '#25272c', far: '#2a2d31', grass: '#26362c', street: '#3b3e46', edge: '#1f2125', main: '#4b4f59', mainEdge: '#1f2125', motorway: '#75684a', motorwayEdge: '#3f392b', park: '#213a2c', water: '#16344e', building: '#2e3138', border: '#6d6a74',
  text: '#a4a8b1', strong: '#e3e5ea', halo: 'rgba(24,25,29,.92)', parkText: '#7db98c', waterText: '#6ba5cf', badge: '#43474f', badgeText: '#d9dce2',
}
export const looks = {
  light, dark,
  mutedlight: { ...light, land: '#f5f5f4', far: '#f3f3f1', grass: '#e7ece1', edge: '#e6e6e4', mainEdge: '#dadad7', motorway: '#efefec', motorwayEdge: '#d2d2ce', park: '#dfeada', water: '#cbdfe9', building: '#ececea', text: '#8a8a87', strong: '#62625f' },
  muteddark: { ...dark, motorway: '#4b4f59', motorwayEdge: '#1f2125', park: '#24302a', water: '#1d2c39', text: '#82868e', strong: '#b4b7bd' },
  satellite: {
    isPhoto: true, land: '#5d6650', far: '#5b6a45', grass: '#3d5a34', street: 'rgba(168,166,158,.75)', edge: 'transparent', main: 'rgba(178,176,168,.9)', mainEdge: 'transparent', motorway: 'rgba(190,187,178,.95)', motorwayEdge: 'rgba(70,72,66,.6)', park: '#47633a', water: '#1f3e52', building: '#a9a49a', border: 'rgba(255,255,255,.55)',
    text: '#fff', strong: '#fff', halo: 'rgba(0,0,0,.65)', parkText: '#d5f2c8', waterText: '#c3e3f6', badge: 'rgba(20,20,20,.7)', badgeText: '#fff',
  },
}

/** Places that are on land whatever the table says, as an app opened a map there. */
const known = []
/** Whether names of a part of the world would be out at sea or in a wood. */
const wet = new Map()
export function visit({ latitude, longitude }) {
  if (known.some(one => Math.abs(one.latitude - latitude) < 0.05 && Math.abs(one.longitude - longitude) < 0.05)) return
  known.push({ latitude, longitude })
  wet.clear()
  for (const [key, tile] of tiles) if (+key.split('/')[1] > 7 && Math.abs(tile.middle.latitude - latitude) < 0.5) tiles.delete(key)
}

/** A rough picture of a field of numbers from 0 to 1, as shades that go into each other. It is a little larger than the square. */
function shade(ctx, size, paint) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size + 2, height: size + 2 }), inner = canvas.getContext('2d'), picture = inner.createImageData(size + 2, size + 2)
  for (let y = 0; y < size + 2; y++) for (let x = 0; x < size + 2; x++) picture.data.set(paint((x - 0.5) / size, (y - 0.5) / size), (y * (size + 2) + x) * 4)
  inner.putImageData(picture, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(canvas, -side / size, -side / size, side + 2 * side / size, side + 2 * side / size)
}
const hex = color => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16))

/** One square of the ground at a whole zoom. */
function paint(ctx, z, tileX, tileY, colors) {
  const world = 2 ** z, scale = districts / world, size = side / scale, flat = (points, close = true) => { points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath() }
  const at = (u, v) => { const [x, y] = bend(u, v); return [(x / scale - tileX) * side, (y / scale - tileY) * side] }
  const left = tileX / world, top = tileY / world, grass = hex(colors.grass.startsWith('#') ? colors.grass : '#dcecc6')
  ctx.lineJoin = ctx.lineCap = 'round'

  const place = ([longitude, latitude]) => { const [x, y] = project({ latitude, longitude }); return [(x - left) * world * side, (y - top) * world * side] }
  const drawBorders = width => { ctx.beginPath(); for (const line of earth().borders) flat(line.map(place), false); ctx.strokeStyle = colors.border; ctx.lineWidth = width; ctx.stroke() }
  // Green where it rains, which goes by how far north or south it is.
  const climate = strength => shade(ctx, 24, (x, y) => { const { latitude } = unproject(0, top + y / world), wet = Math.abs(Math.abs(latitude) - 24) / 14, a = (left + x / world) * 90, b = (top + y / world) * 90; return [...grass, 255 * strength * Math.min(Math.max(wet * 0.7 + noise(a, b, 91) * 0.9 + noise(a * 4, b * 4, 92) * 0.35 - 0.75, 0), 1)] })

  if (z < 8) {
    ctx.fillStyle = colors.water
    ctx.fillRect(0, 0, side, side)
    const low = unproject(0, top + 1 / world).latitude, high = unproject(0, top).latitude, from = left * 360 - 180, to = from + 360 / world
    ctx.beginPath()
    for (const ring of earth().coasts) if (ring.right >= from && ring.left <= to && ring.high >= low && ring.low <= high) flat(ring.points.map(place))
    ctx.fillStyle = colors.far
    ctx.fill('evenodd')
    ctx.save()
    ctx.clip('evenodd')
    climate(1)
    ctx.restore()
    drawBorders(z < 4 ? 0.6 : 1)
    return
  }

  ctx.fillStyle = z < 11 ? colors.far : colors.land
  ctx.fillRect(0, 0, side, side)
  if (z < 11) climate((11 - z) / 3.5)
  const u = left * districts, v = top * districts
  if (colors.isPhoto) shade(ctx, 64, (x, y) => { const a = u + x * scale, b = v + y * scale, dot = noise(a * 9, b * 9, 93) * 0.5 + noise(a * 40, b * 40, 94) * 0.5, tone = dot > 0.5 ? 255 : 0; return [tone, tone, tone * 0.8, Math.abs(dot - 0.5) * 110] })
  /** All of a field that is more than 0, such as the water. */
  const fill = (field, color, steps = 32) => {
    const values = []
    for (let y = 0; y <= steps; y++) for (let x = 0; x <= steps; x++) values.push(field(u + x / steps * scale, v + y / steps * scale))
    if (values.every(one => one <= 0)) return
    ctx.beginPath()
    pieces(values, steps, points => flat(points.map(([x, y]) => [x * side / steps, y * side / steps])))
    ctx.fillStyle = color
    ctx.fill()
  }
  const inDistricts = tell => { for (let i = Math.floor(u) - 1; i <= Math.floor(u + scale) + 1; i++) for (let j = Math.floor(v) - 1; j <= Math.floor(v + scale) + 1; j++) tell(i, j) }
  const stroke = (color, width) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke() }
  const line = (from, to, steps) => { for (let step = 0; step <= steps; step++) ctx[step ? 'lineTo' : 'moveTo'](...at(from[0] + (to[0] - from[0]) * step / steps, from[1] + (to[1] - from[1]) * step / steps)) }

  if (z > 12) {
    const near = size > 400
    ctx.beginPath()
    inDistricts((i, j) => {
      const { columns, rows, across, down } = district(i, j)
      // Here and there a part of a street is missing, and two blocks are one.
      for (let column = 0; column < columns; column++) for (let row = 0; row < rows; row++) {
        if ((column || !isMain(i, j, true)) && chance(i * 31 + column, j * 37 + row, 21) > 0.1) line([i + across[column], j + down[row]], [i + across[column], j + down[row + 1]], near ? 3 : 1)
        if ((row || !isMain(i, j, false)) && chance(i * 31 + column, j * 37 + row, 22) > 0.16) line([i + across[column], j + down[row]], [i + across[column + 1], j + down[row]], near ? 3 : 1)
      }
    })
    const width = Math.max(size * 0.0092, 1.1)
    if (z > 13) stroke(colors.edge, width + 1.4)
    stroke(colors.street, width)
    if (z > 15 || colors.isPhoto && z > 13) {
      ctx.beginPath()
      inDistricts((i, j) => {
        const { columns, rows, across, down } = district(i, j), gap = 0.011
        for (let column = 0; column < columns; column++) for (let row = 0; row < rows; row++) {
          const x = i + across[column] + gap, y = j + down[row] + gap, wide = across[column + 1] - across[column] - gap * 2, tall = down[row + 1] - down[row] - gap * 2, [cornerX, cornerY] = at(x, y)
          if (wide < 0.02 || tall < 0.02 || cornerX > side || cornerY > side || cornerX < -size / 4 || cornerY < -size / 4) continue
          // Houses stand in two rows, with their backs to each other.
          const count = Math.max(Math.round(wide / 0.018), 1)
          for (let house = 0; house < count * 2; house++) {
            const seed = house + column * 64 + row * 1024
            if (chance(i * 31 + seed, j, 23) < 0.14) continue
            const a = x + wide * ((house >> 1) + 0.06) / count, b = a + wide * (0.72 + chance(i + seed, j, 24) * 0.18) / count, deep = tall * (0.26 + chance(i + seed, j, 25) * 0.16), c = house % 2 ? y + tall - deep : y, d = c + deep
            flat([at(a, c), at(b, c), at(b, d), at(a, d)])
          }
        }
      })
      ctx.fillStyle = colors.building
      ctx.globalAlpha = colors.isPhoto ? 0.5 : 1
      ctx.fill()
      ctx.globalAlpha = 1
      if (!colors.isPhoto && z > 16) stroke(colors.edge, 0.6)
    }
  }
  if (z > 11) {
    ctx.beginPath()
    inDistricts((i, j) => { const { across, down, parks } = district(i, j); for (const { left, right, top, bottom } of parks) flat([[left, top], [(left + right) >> 1, top], [right, top], [right, (top + bottom) >> 1], [right, bottom], [(left + right) >> 1, bottom], [left, bottom], [left, (top + bottom) >> 1]].map(([x, y]) => at(i + across[x] + (x === left ? 0.008 : x === right ? -0.008 : 0), j + down[y] + (y === top ? 0.008 : y === bottom ? -0.008 : 0)))) })
    ctx.fillStyle = colors.park
    ctx.fill()
  }
  fill(woodAt, colors.park)
  if (colors.isPhoto && z > 11) shade(ctx, 64, (x, y) => { const a = u + x * scale, b = v + y * scale; return [20, 34, 14, Math.max(0, woodAt(a, b) > 0 ? noise(a * 60, b * 60, 95) * 130 : 0)] })
  fill(waterAt, colors.water, 48)
  for (const [isWanted, color, edge, width] of [[isMotorway, colors.motorway, colors.motorwayEdge, Math.max(size * 0.02, z < 11 ? 1.6 : 2.6)], [null, colors.main, colors.mainEdge, Math.max(size * 0.0155, 1.4)]].reverse()) {
    if (z < (isWanted ? 9 : 11)) continue
    ctx.beginPath()
    const steps = Math.min(Math.max(Math.round(size / 24), 2), 12)
    inDistricts((i, j) => {
      for (const isDown of [true, false]) if (isMotorway(isDown ? i : j, isDown) ? isWanted : !isWanted && isMain(i, j, isDown)) line([i, j], isDown ? [i, j + 1] : [i + 1, j], steps)
    })
    stroke(edge, width + (z < 12 ? 0.9 : 1.8))
    stroke(color, width)
  }
  const corner = unproject(left, top), other = unproject(left + 1 / world, top + 1 / world), sea = seaNear({ left: corner.longitude, right: corner.longitude + 360 / world, low: other.latitude, high: corner.latitude }, known)
  if (sea) fill((a, b) => { const { latitude, longitude } = unproject(a / districts, b / districts); return sea(longitude, latitude) }, colors.water, z < 11 ? 48 : 24)
  if (z < 11) drawBorders(1)
}

const tiles = new Map(), ids = new WeakMap()
let count = 0
const idOf = colors => { if (!ids.has(colors)) ids.set(colors, ++count); return ids.get(colors) }
/** How many squares are kept: more than the largest map shows, or each one drawn would push another out. */
let most = 72
/** A square of the ground, or nothing if it isn't there yet and there is no time to draw it. */
function tile(z, x, y, colors, isNeeded) {
  const world = 2 ** z, key = `${idOf(colors)}/${z}/${((x % world) + world) % world}/${y}`, found = tiles.get(key)
  if (found) { tiles.delete(key); tiles.set(key, found); return found.canvas }
  if (!isNeeded) return
  const scale = Math.min(window.devicePixelRatio || 1, 2), canvas = Object.assign(document.createElement('canvas'), { width: side * scale, height: side * scale }), ctx = canvas.getContext('2d'), column = ((x % world) + world) % world
  ctx.scale(scale, scale)
  paint(ctx, z, column, y, colors)
  tiles.set(key, { canvas, middle: unproject((column + 0.5) / world, (y + 0.5) / world) })
  if (tiles.size > most) tiles.delete(tiles.keys().next().value)
  return canvas
}

/** The squares of a zoom that are in the view, nearest to its middle first. */
export function squares({ x, y, zoom, width, height, heading }, z) {
  const world = 2 ** z, scale = side * 2 ** (zoom - z), far = heading ? Math.hypot(width, height) / 2 : 0, wide = (far || width / 2) / scale, tall = (far || height / 2) / scale, all = []
  for (let row = Math.max(Math.floor(y * world - tall), 0); row <= Math.min(Math.floor(y * world + tall), world - 1); row++) for (let column = Math.floor(x * world - wide); column <= Math.floor(x * world + wide); column++) all.push({ column, row, left: (column - x * world) * scale, top: (row - y * world) * scale, size: scale, far: Math.hypot(column + 0.5 - x * world, row + 0.5 - y * world) })
  return all.sort((a, b) => a.far - b.far)
}

/** Draws the ground. Tells whether some of it is missing for now. */
export function drawGround(ctx, view, colors, time) {
  const z = Math.min(Math.max(Math.round(view.zoom), 0), 20), start = performance.now()
  const all = squares(view, z)
  let isMissing = false
  most = Math.max(most, all.length * 2)
  for (const { column, row, left, top, size } of all) {
    const canvas = tile(z, column, row, colors, performance.now() - start < time)
    if (canvas) { ctx.drawImage(canvas, left, top, size + 0.5, size + 0.5); continue }
    isMissing = true
    // What there is of it from further away, or from nearer.
    let isFound = false
    for (let up = 1; up < 6 && up <= z && !isFound; up++) {
      const part = 2 ** up, larger = tile(z - up, Math.floor(column / part), Math.floor(row / part), colors)
      if (!larger) continue
      const piece = larger.width / part
      ctx.drawImage(larger, (column - Math.floor(column / part) * part) * piece, (row - Math.floor(row / part) * part) * piece, piece, piece, left, top, size + 0.5, size + 0.5)
      isFound = true
    }
    if (!isFound) for (let part = 0; part < 4; part++) { const smaller = tile(z + 1, column * 2 + part % 2, row * 2 + (part >> 1), colors); if (smaller) ctx.drawImage(smaller, left + part % 2 * size / 2, top + (part >> 1) * size / 2, size / 2 + 0.5, size / 2 + 0.5) }
  }
  return isMissing
}

const pick = (list, ...seed) => list[Math.floor(chance(...seed) * list.length)]
const split = text => text.split(' ')
const first = split('River East West North South High Old New Green Spring Oak Maple Hill Lake Stone Bridge Mill King Queen Rose Ash Elm Church Market Garden Harbour Sunny Silver'), last = split('side gate field wood ton ville view dale brook park hill haven')
const trees = split('Maple Oak Pine Cedar Elm Willow Birch Chestnut Walnut Laurel Linden Juniper Magnolia Sycamore Cypress Franklin Washington Lincoln Madison Jackson Park Lake Hill River Church Mill Spring Market Bridge Garden Union Grand Orchard Prospect Highland Forest Meadow Valley Sunset Harbor Pearl Mercer Bryant Clay Webster Grove Hayes Vine')
const districtName = (i, j) => { const start = pick(first, i, j, 31), end = pick(last, i, j, 32); return start.toLowerCase().endsWith(end) ? `${start} Village` : start + end }
const streetName = (i, j, line, isDown) => `${pick(trees, i * 31 + line, j, isDown ? 33 : 34)} ${pick(isDown ? ['Street', 'Street', 'Lane', 'Place'] : ['Avenue', 'Avenue', 'Road', 'Drive'], i, j * 31 + line, 35)}`
const shops = [['#ff9500', ['Corner Café', 'Blue Door Coffee', 'Morning Roast', 'Noodle House', 'Trattoria Lina', 'Taquería Sol', 'The Green Fork']], ['#ffb300', ['City Market', 'Fresh & Co', 'Bookshop', 'Flower Studio']], ['#a67c52', ['Town Library', 'Primary School']], ['#ff4d6d', ['City Clinic', 'Pharmacy']], ['#b565d9', ['Hotel Aurora', 'The Grand Inn', 'Cinema']], ['#3b9dff', ['Parking', 'Central Station']]]

/** Draws the names. `point` tells where something of the world is in the view. */
export function drawNames(ctx, { zoom, width, height, x: middleX, y: middleY }, point, colors, { hasShops = true } = {}) {
  const taken = []
  const write = (text, x, y, { size = 11, weight = 500, color = colors.text, turn = 0, isLeft, room = 0 }) => {
    ctx.font = `${weight} ${size}px ${font}`
    const wide = ctx.measureText(text).width, half = turn ? Math.abs(Math.cos(turn)) * wide / 2 + size / 2 : wide / 2, tall = turn ? Math.abs(Math.sin(turn)) * wide / 2 + size / 2 : size / 2 + 1, shift = isLeft ? half : 0
    const box = [x + shift - half - 4 - room, y - tall - 2 - room, x + shift + half + 4 + room, y + tall + 2 + room]
    if (box[0] > width || box[2] < 0 || box[1] > height || box[3] < 0 || taken.some(one => box[0] < one[2] && box[2] > one[0] && box[1] < one[3] && box[3] > one[1])) return false
    taken.push(box)
    ctx.save()
    ctx.translate(x + shift, y)
    ctx.rotate(turn)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = colors.halo
    ctx.strokeText(text, 0, 0)
    ctx.fillStyle = color
    ctx.fillText(text, 0, 0)
    ctx.restore()
    return true
  }
  const isNear = ([x, y], room = 60) => x > -room && y > -room && x < width + room && y < height + room
  if (zoom < 7) for (const { size, name, ...place } of earth().names) {
    const wide = Math.sqrt(size) * side * 2 ** zoom / 360, at = point(project(place))
    if (wide > 26 && isNear(at)) write(name, ...at, { size: Math.min(10 + wide / 60, 15), weight: 600, color: colors.strong })
  }
  if (zoom > 2.6 && zoom < 12) for (const { rank, name, ...place } of cities) {
    if (rank > (zoom - 2.4) * 1.3) continue
    const at = point(project(place)), isLarge = rank < 2
    if (!isNear(at)) continue
    if (zoom < 8.5) { if (write(name, at[0] + 6, at[1], { size: isLarge ? 12 : 11, weight: isLarge ? 600 : 500, color: isLarge ? colors.strong : colors.text, isLeft: true })) { ctx.beginPath(); ctx.arc(...at, 2, 0, 7); ctx.fillStyle = colors.strong; ctx.strokeStyle = colors.halo; ctx.lineWidth = 2; ctx.stroke(); ctx.fill() } } else write(name, ...at, { size: 17, weight: 600, color: colors.strong, room: 6 })
  }
  if (zoom < 10) return
  const size = side * 2 ** zoom / districts, far = Math.hypot(width, height) / 2 / size, u = middleX * districts, v = middleY * districts, all = []
  const at = (u, v) => { const [x, y] = bend(u, v); return point([x / districts, y / districts]) }, isSea = (u, v) => { const [x, y] = bend(u, v); return isWet(x, y) }
  for (let i = Math.floor(u - far) - 1; i <= u + far + 1; i++) for (let j = Math.floor(v - far) - 1; j <= v + far + 1; j++) all.push([i, j])
  // Numbers of motorways.
  if (zoom < 16) for (const [i, j] of all) for (const isDown of [true, false]) if (isMotorway(isDown ? i : j, isDown) && (isDown ? j : i) % (zoom < 12 ? 6 : 2) === 0) {
    const place = isDown ? [i, j + 0.5] : [i + 0.5, j], [x, y] = at(...place), number = String(1 + Math.floor(chance(isDown ? i : j, isDown ? 1 : 2, 36) * 280)), wide = number.length * 6 + 8, box = [x - wide / 2 - 30, y - 30, x + wide / 2 + 30, y + 30]
    if (!isNear([x, y], 0) || isSea(...place) || taken.some(one => box[0] < one[2] && box[2] > one[0] && box[1] < one[3] && box[3] > one[1])) continue
    taken.push([x - wide / 2 - 3, y - 11, x + wide / 2 + 3, y + 11])
    ctx.beginPath()
    ctx.roundRect(x - wide / 2, y - 7.5, wide, 15, 4)
    ctx.fillStyle = colors.badge
    ctx.fill()
    ctx.strokeStyle = colors.badgeText
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.font = `600 9.5px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = colors.badgeText
    ctx.fillText(number, x, y + 0.5)
  }
  if (zoom > 11.6 && zoom < 15.6) for (const [i, j] of all) {
    const middle = [i + 0.5, j + 0.45], place = at(...middle)
    if (chance(i, j, 37) < (zoom < 13 ? 0.35 : 0.8) && isNear(place) && !isSea(...middle)) write(districtName(i, j), ...place, { size: zoom < 13 ? 11.5 : 13, weight: 600, color: colors.text, room: 8 })
  }
  if (zoom > 14.2) for (const [i, j] of all) {
    const { across, down, parks } = district(i, j)
    for (const { left, right, top, bottom } of parks) {
      const middle = [i + (across[left] + across[right]) / 2, j + (down[top] + down[bottom]) / 2], place = at(...middle)
      if ((right - left) * (bottom - top) * size > (zoom > 16 ? 0 : 1400) && isNear(place) && !isSea(...middle)) write(`${pick(first, i * 31 + left, j * 31 + top, 38)} ${pick(['Park', 'Park', 'Gardens', 'Square'], i + left, j + top, 39)}`, ...place, { size: 11, weight: 600, color: colors.parkText, room: 4 })
    }
    if (zoom < 15.4) continue
    if (hasShops && zoom > 15.8) for (let shop = 0; shop < 14; shop++) {
      const column = Math.floor(chance(i * 31 + shop, j, 41) * across.length), middle = [i + across[column] + (column ? -0.016 : 0.02), j + 0.03 + chance(i * 31 + shop, j, 42) * 0.94], place = at(...middle), [color, names] = pick(shops, i * 31 + shop, j, 43)
      if (!isNear(place, 0) || isSea(...middle) || parks.some(one => middle[0] - i > across[one.left] && middle[0] - i < across[one.right] && middle[1] - j > down[one.top] && middle[1] - j < down[one.bottom])) continue
      if (!write(pick(names, i * 31 + shop, j, 44), place[0] + 11, place[1], { size: 11, weight: 600, color: colors.isPhoto ? '#fff' : color, isLeft: true, room: 6 })) continue
      ctx.beginPath()
      ctx.arc(...place, 7, 0, 7)
      ctx.fillStyle = color
      ctx.fill()
      ctx.beginPath()
      ctx.arc(...place, 2.4, 0, 7)
      ctx.fillStyle = '#fff'
      ctx.fill()
    }
    for (const isDown of [true, false]) {
      const lines = isDown ? across : down
      for (let index = 1; index < lines.length - 1; index++) {
        const where = 0.2 + chance(i * 31 + index, j, isDown ? 45 : 46) * 0.6, place = isDown ? [i + lines[index], j + where] : [i + where, j + lines[index]], [x, y] = at(...place)
        if (!isNear([x, y]) || isSea(...place)) continue
        const [nextX, nextY] = at(place[0] + (isDown ? 0 : 0.01), place[1] + (isDown ? 0.01 : 0)), turn = Math.atan2(nextY - y, nextX - x)
        write(streetName(i, j, index, isDown), x, y, { size: 10.5, turn: turn > Math.PI / 2 ? turn - Math.PI : turn <= -Math.PI / 2 ? turn + Math.PI : turn, room: 10 })
      }
    }
  }
}
function isWet(u, v) {
  const key = `${Math.floor(u * 4)}/${Math.floor(v * 4)}`
  if (!wet.has(key)) {
    const { latitude, longitude } = unproject(u / districts, v / districts), sea = seaNear({ left: longitude, right: longitude, low: latitude, high: latitude }, known)
    if (wet.size > 4000) wet.clear()
    wet.set(key, waterAt(u, v) > 0 || woodAt(u, v) > 0 || sea?.(longitude, latitude) > 0)
  }
  return wet.get(key)
}
