// Writes shims/Expo/symbols/table.json from the browser frameworks' tables of icons: node scripts/symbols.mjs <their folder>
// Names are those of SF Symbols, drawings are Lucide's (ISC licence), and sizes were measured on iOS.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const from = join(process.argv[2], 'Packages/WebGraphics/Sources/WebGraphics/Text')
const read = name => readFileSync(join(from, `SystemSymbol${name}.swift`), 'utf8')
const blobs = text => [...text.matchAll(/"""\n([^]*?)\n"""/g)].map(([, blob]) => blob.split('\n'))

/** The place of a part of a drawing, which is a list of numbers: 0 moves, 1 draws a line, 2 a curve, 3 closes. */
function boxOf(ops) {
  const box = [Infinity, Infinity, -Infinity, -Infinity], add = (x, y) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y) }
  let x = 0, y = 0
  for (let i = 0; i < ops.length;) {
    const op = ops[i++]
    if (op === 3) continue
    if (op === 2) {
      const [a, b, c, d, e, f] = ops.slice(i, i += 6)
      for (let t = 0.05; t <= 1; t += 0.05) {
        const s = 1 - t, at = (p, q, r, u) => s * s * s * p + 3 * s * s * t * q + 3 * s * t * t * r + t * t * t * u
        add(at(x, a, c, e), at(y, b, d, f))
      }
      [x, y] = [e, f]
    } else [x, y] = ops.slice(i, i += 2)
    add(x, y)
  }
  return box
}
const holds = (a, b) => b[0] >= a[0] - 0.01 && b[1] >= a[1] - 0.01 && b[2] <= a[2] + 0.01 && b[3] <= a[3] + 0.01
function subpaths(ops) {
  const parts = []
  for (let i = 0; i < ops.length;) {
    if (ops[i] === 0) parts.push([])
    const length = ops[i] === 2 ? 7 : ops[i] === 3 ? 1 : 3
    parts.at(-1).push(...ops.slice(i, i += length))
  }
  return parts
}
/** What surrounds the rest of a drawing, and that rest. */
function split(ops, first) {
  const container = ops.slice(0, first), rest = ops.slice(first)
  if (!first || !rest.length || holds(boxOf(container), boxOf(rest))) return [container, rest]
  const parts = subpaths(ops), boxes = parts.map(boxOf)
  const holder = boxes.findIndex((box, index) => boxes.every((one, at) => at === index || (String(one) !== String(box) && holds(box, one))))
  return holder < 0 || parts.length < 2 ? [container, rest] : [parts[holder], parts.filter((_, at) => at !== holder).flat()]
}
function pathOf(ops) {
  let text = ''
  for (let i = 0; i < ops.length;) {
    const op = ops[i++], count = [2, 2, 6, 0][op]
    text += 'MLCZ'[op] + ops.slice(i, i += count).map(one => Math.round(one * 100) / 100).join(' ').replaceAll(' -', '-')
  }
  return text
}

const [names, outlines] = blobs(read('Glyphs')), inks = new Map(blobs(read('Ink'))[0].map(line => line.split('|')))
const layers = new Map()
for (const line of blobs(read('Layers'))[0]) {
  const [key, list] = line.split('|')
  for (const name of list.split(',')) {
    const entry = layers.get(name) ?? ['', '']
    if (key.startsWith('m:')) entry[1] = key.slice(2)
    else entry[0] = key
    layers.set(name, entry)
  }
}
const round = box => box.map(one => Math.round(one * 100) / 100).join(' ')
const drawings = new Map(outlines.map(line => { const [name, first, box, ops] = line.split('|'); return [name, { box: box.split(' ').map(Number), parts: split(ops.split(' ').map(Number), Number(first)) }] }))
const icons = Object.fromEntries([...drawings].map(([name, { box, parts }]) => [name, [round(box), ...parts.map(pathOf)]]))

/**
 * How icons look when they are filled, where filling all of their lines only makes a blob. A letter for each part of the drawing:
 * it is filled, stays a line, is cut out, or isn't there (-). Then other parts that are added (+) or cut out (-).
 */
const fills = {
  camera: 'fc', 'credit-card': 'fc', map: 'fcc', eye: 'fc', 'shopping-cart': 'lfff', image: 'fcc', briefcase: 'lf -M1 13L23 13', gift: 'cflf -M4 11L20 11', lock: 'fl', 'lock-open': 'fl',
  'gamepad-2': 'fcccc', bus: 'cccffff', medal: 'fcccfc', 'bed-double': 'ffcc -M4 10L20 10', banknote: 'fccc', timer: 'lcf', package: 'fccc', 'briefcase-medical': 'ccl--f', tag: 'fc', 'alarm-clock': 'fcllll',
  'trash-2': 'ccfll', 'file-text': 'fcccc', palette: 'fcccc', archive: 'ffc -M4 8L20 8', pill: 'fc', printer: 'fff -M6 14L18 14M6 9L18 9', smartphone: 'fc', clipboard: 'cf', keyboard: 'fcccccccc', file: 'fc', ticket: 'fccc', 'grid-3x3': 'fcccc', 'panel-left': 'fc', table: 'fccc',
  'messages-square': 'f- +M20 9C21.1 9 22 9.9 22 11L22 21.29C22 21.57 21.83 21.83 21.56 21.94C21.3 22.05 20.99 21.99 20.79 21.79L18.59 19.59C18.21 19.21 17.7 19 17.17 19L10 19C8.9 19 8 18.1 8 17L8 15L14 15C16.76 15 19 12.76 19 10L19 9Z',
  users: 'ff-f +M22 21L22 19C22 17.18 20.76 15.58 19 15.13L18.7 21Z', 'book-open': 'fc',
  'chart-pie': 'f- +M21.21 15.89C19.47 20.02 15.15 22.49 10.71 21.91C6.27 21.33 2.73 17.84 2.1 13.4C1.47 8.97 3.89 4.62 8 2.83L9.5 14.5Z',
  terminal: '-- +M5 3L19 3C20.11 3 21 3.9 21 5L21 19C21 20.11 20.11 21 19 21L5 21C3.9 21 3 20.11 3 19L3 5C3 3.9 3.9 3 5 3Z -M7 8L10 11L7 14M12 15L16 15',
}
const opsOf = path => [...path.matchAll(/([MLCZ])([^MLCZ]*)/g)].flatMap(([, kind, rest]) => ['MLCZ'.indexOf(kind), ...(rest.match(/-?[\d.]+/g) ?? []).map(Number)])
/** A line there and back, which has nothing inside that could be filled. */
function thereAndBack(ops) {
  const points = [], kinds = []
  for (let i = 0; i < ops.length;) { const op = ops[i++], count = [2, 2, 6, 0][op]; kinds.push(op); points.push(ops.slice(i, i += count)) }
  if (kinds.at(-1) === 3) return [...ops, ...thereAndBack(ops.slice(0, -1))]
  const back = []
  for (let at = kinds.length - 1; at > 0; at--) {
    const from = points[at - 1].slice(-2)
    back.push(...kinds[at] === 2 ? [2, ...points[at].slice(2, 4), ...points[at].slice(0, 2), ...from] : [1, ...from])
  }
  return [...ops, ...back]
}
for (const [icon, text] of Object.entries(fills)) {
  const [letters, more = ''] = text.split(/ (.+)/), { box, parts } = drawings.get(icon), subs = parts.flatMap(subpaths)
  if (subs.length !== letters.length) throw new Error(`${icon} has ${subs.length} parts: ${subs.map(pathOf).join(' ')}`)
  const of = kind => subs.filter((_, at) => letters[at] === kind), added = [...more.matchAll(/([+-])(M.*?)(?= [+-]M|$)/g)], own = sign => added.filter(one => one[1] === sign).flatMap(one => opsOf(one[2]))
  const whole = [...of('f').flat(), ...of('l').flatMap(thereAndBack), ...own('+')], around = boxOf(whole)
  icons[`${icon}-fill`] = [round(/^-+$/.test(letters) ? [around[0] - 1, around[1] - 1, around[2] + 1, around[3] + 1] : box), pathOf(whole), pathOf([...of('c').flat(), ...own('-')])]
}
// Two that Lucide has nothing similar for: a chart with upright bars, and a pin with a ball.
icons['upright-bars'] = ['1 2 23 21', 'M2 12L6 12L6 20L2 20ZM10 3L14 3L14 20L10 20ZM18 8L22 8L22 20L18 20Z', '']
icons['ball-pin'] = ['7 1 17 23', 'M16 6C16 8.21 14.21 10 12 10C9.79 10 8 8.21 8 6C8 3.79 9.79 2 12 2C14.21 2 16 3.79 16 6Z', 'M12 10L12 22']
// The icon, whether it is filled (1) or has its second part cut out (2), its size and where its ink is, its layers and its own colour.
// Some that the frameworks leave empty are so common that they are filled here.
const filled = { 'person.fill': 1, 'trash.fill': 1, 'gearshape.fill': 2, 'bandage.fill': 2, mappin: 1 }
const others = { 'suitcase.fill': 'briefcase', suitcase: 'briefcase', 'chart.bar': 'upright-bars', 'chart.bar.fill': 'upright-bars', 'chart.bar.xaxis': 'upright-bars', mappin: 'ball-pin' }
const symbols = Object.fromEntries(names.map(line => {
  const [name, first, mode] = line.split('|'), icon = others[name] ?? first, [layer, colour] = layers.get(name) ?? ['', ''], isFilled = (filled[name] ?? mode) == 1 && fills[icon]
  return [name, [isFilled ? `${icon}-fill` : icon, isFilled ? 2 : filled[name] ?? mode, inks.get(name) ?? '', layer, colour].join('|').replace(/\|+$/, '')]
}))
const lines = all => `{\n${Object.entries(all).map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)}`).join(',\n')}\n}`
writeFileSync(new URL('../shims/Expo/symbols/table.json', import.meta.url), `{"icons":${lines(icons)},\n"symbols":${lines(symbols)}}\n`)
console.log(Object.keys(symbols).length, 'symbols')
