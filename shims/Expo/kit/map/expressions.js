// The little language in which Mapbox's and MapLibre's styles say what depends on the zoom and on a place's own values.
const isList = Array.isArray
/** A style as these packages hand it to a phone, as plain values again. */
export const plain = value => {
  if (!value || typeof value !== 'object' || !('type' in value && 'value' in value)) return value
  return value.type === 'array' ? value.value.map(plain) : value.type === 'hashmap' ? Object.fromEntries(value.value.map(([name, one]) => [plain(name), plain(one)])) : value.value
}
export const plainStyle = style => Object.fromEntries(Object.entries(style ?? {}).map(([name, one]) => [name, one && typeof one === 'object' && 'stylevalue' in one ? plain(one.stylevalue) : one]))

const named = new Map()
/** A colour as four numbers, each from 0 to 1. */
export function colorOf(value) {
  if (isList(value)) return value
  if (typeof value === 'number') return [value >>> 16 & 255, value >>> 8 & 255, value & 255, value >>> 24].map(one => one / 255)
  if (typeof value !== 'string') throw new Error('Not a colour')
  if (named.has(value)) return named.get(value)
  let found, text = value.trim().toLowerCase()
  if (!/^(?:#|rgba?\(|hsla?\()/.test(text) && typeof document !== 'undefined') { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#010203'; c.fillStyle = text; text = c.fillStyle === '#010203' ? '' : c.fillStyle }
  const hex = text.match(/^#([0-9a-f]{3,8})$/)?.[1], parts = text.match(/^(rgb|hsl)a?\((.*)\)$/)
  if (hex) { const all = hex.length < 5 ? [...hex].map(one => one + one) : hex.match(/../g); found = [0, 1, 2, 3].map(at => (at in all ? parseInt(all[at], 16) / 255 : 1)) }
  else if (parts) {
    const all = parts[2].split(/[\s,/]+/).filter(Boolean), share = (one, whole) => (/%$/.test(one) ? parseFloat(one) / 100 : parseFloat(one) / whole), alpha = all[3] === undefined ? 1 : share(all[3], 1)
    if (parts[1] === 'rgb') found = [...all.slice(0, 3).map(one => share(one, 255)), alpha]
    else { const [hue, much, light] = [parseFloat(all[0]), share(all[1], 100), share(all[2], 100)], at = n => { const k = (n + hue / 30) % 12; return light - much * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; found = [at(0), at(8), at(4), alpha] }
  }
  if (!found || found.some(Number.isNaN)) throw new Error(`Not a colour: ${value}`)
  named.set(value, found)
  return found
}
export const toCss = ([r, g, b, a]) => `rgba(${[r, g, b].map(one => Math.round(one * 255)).join(',')},${Math.round(a * 1000) / 1000})`

const typeOf = value => (value === null || value === undefined ? 'null' : isList(value) ? 'array' : typeof value)
const text = value => (value === null || value === undefined ? '' : typeof value === 'object' ? (value.isFormat ? value.parts.map(one => one.text).join('') : JSON.stringify(value)) : String(value))
const kinds = { Point: 'Point', MultiPoint: 'Point', LineString: 'LineString', MultiLineString: 'LineString', Polygon: 'Polygon', MultiPolygon: 'Polygon' }
const own = (from, name) => (from && Object.hasOwn(from, name) ? from[name] : null)
const check = type => (run, parts) => { for (const part of parts) { const value = run(part); if (typeOf(value) === type) return value } throw new Error(`Expected a ${type}`) }
/** Between two values: numbers, lists of them, and colours. */
function mix(a, b, part) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * part
  if (isList(a) && isList(b)) return a.map((one, index) => mix(one, b[index] ?? one, part))
  const [from, to] = [colorOf(a), colorOf(b)], alpha = from[3] + (to[3] - from[3]) * part
  // The colours count as much as they cover, so that one that fades out doesn't turn black on its way.
  return [...[0, 1, 2].map(at => (alpha ? (from[at] * from[3] * (1 - part) + to[at] * to[3] * part) / alpha : 0)), alpha]
}
/** What a row of steps says for a value. `base` is how much faster it goes at the end. */
function between(stops, value, curve = ['linear']) {
  if (typeof value !== 'number') throw new Error('Expected a number')
  if (value <= stops[0][0]) return stops[0][1]()
  const at = stops.findLastIndex(one => one[0] <= value)
  if (at === stops.length - 1) return stops[at][1]()
  const [from, to] = [stops[at], stops[at + 1]], far = value - from[0], all = to[0] - from[0], [kind, base = 1] = curve
  const part = kind === 'exponential' && base !== 1 ? (base ** far - 1) / (base ** all - 1) : kind === 'cubic-bezier' ? bezier(curve.slice(1), far / all) : far / all
  return mix(from[1](), to[1](), part)
}
function bezier([x1, y1, x2, y2], x) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  let [low, high] = [0, 1]
  for (let turn = 0; turn < 20; turn++) { const middle = (low + high) / 2; if (at(x1, x2, middle) < x) low = middle; else high = middle }
  return at(y1, y2, low)
}
const pairs = (list, from) => Array.from({ length: Math.floor((list.length - from) / 2) }, (_, index) => [list[from + index * 2], list[from + index * 2 + 1]])
const compare = test => (run, [a, b]) => { const [left, right] = [run(a), run(b)]; if (typeOf(left) !== typeOf(right)) throw new Error('Two kinds of values'); return test(left, right) }
const maths = { '/': (a, b) => a / b, '%': (a, b) => a % b, '^': (a, b) => a ** b, sqrt: Math.sqrt, ln: Math.log, log2: Math.log2, log10: Math.log10, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, abs: Math.abs, ceil: Math.ceil, floor: Math.floor, round: one => Math.sign(one) * Math.round(Math.abs(one)), min: Math.min, max: Math.max, '+': (...all) => all.reduce((a, b) => a + b, 0), '*': (...all) => all.reduce((a, b) => a * b, 1), '-': (a, b) => (b === undefined ? -a : a - b) }

const words = {
  literal: (_, [value]) => value, zoom: (_, __, now) => now.zoom, pitch: (_, __, now) => now.pitch ?? 0, pi: () => Math.PI, e: () => Math.E, ln2: () => Math.LN2,
  'heatmap-density': (_, __, now) => now.density, 'line-progress': (_, __, now) => now.progress, accumulated: (_, __, now) => now.accumulated,
  id: (_, __, now) => now.feature?.id ?? null, properties: (_, __, now) => now.feature?.properties ?? {}, 'geometry-type': (_, __, now) => kinds[now.feature?.geometry?.type] ?? null,
  'feature-state': (run, [name], now) => own(now.state, run(name)),
  get: (run, [name, from], now) => own(from === undefined ? now.feature?.properties : run(from), run(name)),
  has: (run, [name, from], now) => Object.hasOwn((from === undefined ? now.feature?.properties : run(from)) ?? {}, run(name)),
  at: (run, [index, from]) => { const all = run(from), at = run(index); if (!(at in all)) throw new Error('Not in the list'); return all[at] },
  in: (run, [one, from]) => { const all = run(from); return all === null || all === undefined ? false : all.includes(isList(all) ? run(one) : text(run(one))) },
  'index-of': (run, [one, from, start]) => run(from).indexOf(run(one), start === undefined ? 0 : run(start)),
  slice: (run, [from, start, end]) => run(from).slice(run(start), end === undefined ? undefined : run(end)),
  length: (run, [from]) => run(from).length, split: (run, [from, by]) => run(from).split(run(by)), join: (run, [from, by]) => run(from).join(run(by)),
  '==': (run, [a, b]) => run(a) === run(b), '!=': (run, [a, b]) => run(a) !== run(b),
  '<': compare((a, b) => a < b), '>': compare((a, b) => a > b), '<=': compare((a, b) => a <= b), '>=': compare((a, b) => a >= b),
  '!': (run, [one]) => !run(one), all: (run, parts) => parts.every(one => run(one)), any: (run, parts) => parts.some(one => run(one)),
  case: (run, parts) => { for (const [test, value] of pairs(parts, 0)) if (run(test)) return run(value); return run(parts.at(-1)) },
  match: (run, parts) => { const value = run(parts[0]); for (const [test, result] of pairs(parts.slice(0, -1), 1)) if (isList(test) ? test.includes(value) : test === value) return run(result); return run(parts.at(-1)) },
  coalesce: (run, parts, now) => { for (const part of parts) { const value = run(part); if (value !== null && value !== undefined && !(value.isImage && now.hasImage && !now.hasImage(value.name))) return value } return null },
  step: (run, [input, first, ...rest]) => { const value = run(input); let found = first; for (const [from, result] of pairs(rest, 0)) if (value >= from) found = result; return run(found) },
  interpolate: (run, [curve, input, ...rest]) => between(pairs(rest, 0).map(([from, value]) => [from, () => run(value)]), run(input), curve),
  let: (_, parts, now) => { const named = { ...now.named }, pick = value => evaluate(value, { ...now, named }); for (const [name, value] of pairs(parts.slice(0, -1), 0)) named[name] = pick(value); return pick(parts.at(-1)) },
  var: (_, [name], now) => now.named?.[name],
  concat: (run, parts) => parts.map(one => text(run(one))).join(''), upcase: (run, [one]) => text(run(one)).toUpperCase(), downcase: (run, [one]) => text(run(one)).toLowerCase(),
  'to-string': (run, [one]) => text(run(one)), 'to-boolean': (run, [one]) => !!run(one), 'to-color': (run, parts) => { for (const part of parts) try { return colorOf(run(part)) } catch { /* The next one. */ } throw new Error('Not a colour') },
  'to-number': (run, parts) => { for (const part of parts) { const value = run(part), number = value === null ? 0 : Number(value); if (!Number.isNaN(number)) return number } throw new Error('Not a number') },
  'to-rgba': (run, [one]) => colorOf(run(one)).map((part, index) => (index < 3 ? part * 255 : part)),
  rgb: (run, parts) => [...parts.map(one => run(one) / 255), 1], rgba: (run, parts) => parts.map((one, index) => run(one) / (index < 3 ? 255 : 1)),
  hsl: (run, parts) => { const [h, s, l] = parts.map(run); return colorOf(`hsl(${h} ${s}% ${l}%)`) }, hsla: (run, parts) => { const [h, s, l, a] = parts.map(run); return colorOf(`hsla(${h} ${s}% ${l}% / ${a})`) },
  string: check('string'), number: check('number'), boolean: check('boolean'), object: check('object'), array: (run, parts) => { const value = run(parts.at(-1)); if (!isList(value)) throw new Error('Expected a list'); return value },
  typeof: (run, [one]) => typeOf(run(one)), image: (run, [one]) => ({ isImage: true, name: run(one) }),
  format: (run, parts) => { const found = []; for (let at = 0; at < parts.length; at++) { const value = run(parts[at]), next = parts[at + 1], look = next && typeof next === 'object' && !isList(next) ? (at++, next) : {}; found.push({ text: value?.isImage ? '' : text(value), image: value?.isImage ? value.name : undefined, scale: run(look['font-scale'] ?? 1), color: look['text-color'] === undefined ? undefined : run(look['text-color']) }) } return { isFormat: true, parts: found } },
  'number-format': (run, [value, look = {}]) => new Intl.NumberFormat(look.locale ? run(look.locale) : undefined, { ...look.currency && { style: 'currency', currency: run(look.currency) }, minimumFractionDigits: look['min-fraction-digits'] === undefined ? undefined : run(look['min-fraction-digits']), maximumFractionDigits: look['max-fraction-digits'] === undefined ? undefined : run(look['max-fraction-digits']) }).format(run(value)),
  collator: () => 'collator', 'resolved-locale': () => 'en', 'is-supported-script': () => true,
}
words['interpolate-hcl'] = words['interpolate-lab'] = words.interpolate
for (const [name, run] of Object.entries(maths)) words[name] = (pick, parts) => { const all = parts.map(pick); if (all.some(one => typeof one !== 'number')) throw new Error('Expected a number'); return run(...all) }

const isWord = value => isList(value) && typeof value[0] === 'string' && Object.hasOwn(words, value[0])
/** What a value of a style is now. Throws where a phone would go on with what is usual. */
export function evaluate(value, now) {
  if (isWord(value)) return words[value[0]](one => evaluate(one, now), value.slice(1), now)
  // The older way: a row of steps for the zoom, or for one of a place's values.
  if (value && typeof value === 'object' && isList(value.stops)) {
    const { stops, property, base = 1, type = property ? 'exponential' : undefined } = value, input = property ? own(now.feature?.properties, property) : now.zoom
    if (type === 'categorical') { const found = stops.find(one => one[0] === input); if (!found && value.default === undefined) throw new Error('Nothing for it'); return found ? found[1] : value.default }
    if (typeof input !== 'number') { if (value.default === undefined) throw new Error('Expected a number'); return value.default }
    const isGradual = type !== 'interval' && stops.every(one => typeof one[1] === 'number' || isList(one[1]) || isColor(one[1]))
    return isGradual ? between(stops.map(([from, one]) => [from, () => one]), input, ['exponential', base]) : (stops.findLast(one => one[0] <= input) ?? stops[0])[1]
  }
  return value
}
const isColor = value => { try { colorOf(value); return true } catch { return false } }

/** Whether a filter is in the older form, where the first word after the sign is the name of a value. */
function isOld([sign, ...parts]) {
  if (sign === 'none' || sign === '!in' || sign === '!has') return true
  if (sign === 'all' || sign === 'any') return parts.some(one => isList(one) && isOld(one))
  if (sign === 'has') return parts[0] === '$id' || parts[0] === '$type'
  if (sign === 'in') return parts.length > 2 || (typeof parts[0] === 'string' && !isList(parts[1]))
  return /^(?:[=!]=|[<>]=?)$/.test(sign) && parts.length === 2 && typeof parts[0] === 'string' && !isList(parts[1])
}
const orders = { '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b }
function passesOld([sign, name, ...rest], now) {
  const { feature } = now, isThere = name === '$type' || (name === '$id' ? feature.id !== undefined : Object.hasOwn(feature.properties ?? {}, name)), value = name === '$type' ? kinds[feature.geometry?.type] : name === '$id' ? feature.id : feature.properties?.[name]
  if (sign === '==') return value === rest[0]
  if (sign === '!=') return value !== rest[0]
  if (sign === 'in') return rest.includes(value)
  if (sign === '!in') return !rest.includes(value)
  if (sign === 'has') return isThere
  if (sign === '!has') return !isThere
  const all = [name, ...rest].filter(one => one !== undefined)
  if (sign === 'all') return all.every(one => passes(one, now))
  if (sign === 'any') return all.some(one => passes(one, now))
  if (sign === 'none') return !all.some(one => passes(one, now))
  return typeof value === typeof rest[0] && !!orders[sign]?.(value, rest[0])
}
/** Whether a place is one of those that a layer shows. */
export function passes(filter, now) {
  if (typeof filter === 'boolean') return filter
  if (!isList(filter) || !filter.length) return true
  if (isOld(filter)) return passesOld(filter, now)
  try { return evaluate(filter, now) === true } catch { return false }
}
