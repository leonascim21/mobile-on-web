// Where charts put the numbers at their sides, and how they write them: as DGCharts does it on an iPhone.
const next = value => { if (!value || !Number.isFinite(value)) return 0; const size = 10 ** (1 - Math.ceil(Math.log10(Math.abs(value)))); return Math.round(value * size) / size }
/** The numbers along a side: round ones, about as many as asked. */
export function stepsOf(low, high, { labelCount = 6, labelCountForce = false, granularity = 1, granularityEnabled = false } = {}) {
  const count = Math.min(Math.max(labelCount, 2), 25), range = high - low
  if (!(range > 0) || !Number.isFinite(range)) return { values: [], decimals: 0 }
  let step = next(range / count)
  if (granularityEnabled) step = Math.max(step, granularity)
  const size = next(10 ** Math.floor(Math.log10(step)))
  if (Math.floor(step / size) > 5) step = Math.floor(10 * size) || step
  const values = []
  if (labelCountForce) { step = range / (count - 1); for (let index = 0; index < count; index++) values.push(low + step * index) }
  else for (let value = Math.ceil(low / step) * step; value <= Math.floor(high / step + 1e-9) * step + step / 1e6; value += step) values.push(Math.abs(value) < step / 1e6 ? 0 : Number(value.toPrecision(12)))
  return { values, decimals: step < 1 ? Math.ceil(-Math.log10(step)) : 0 }
}
/** How many digits after the point values are written with, by how far they are from each other. */
export const digitsOf = range => { const size = next(range); return size ? Math.max(Math.ceil(-Math.log10(size)) + 2, 0) : 0 }

const units = { MILLISECONDS: 1, SECONDS: 1000, MINUTES: 60000, HOURS: 3600000, DAYS: 86400000 }, two = value => String(value).padStart(2, '0')
/** A date as a pattern of iOS asks for it. */
export function dated(time, pattern = '', locale = 'en-US') {
  const date = new Date(time), name = look => new Intl.DateTimeFormat(locale.replace('_', '-'), look).format(date), hour = date.getHours()
  const parts = { yyyy: date.getFullYear(), YYYY: date.getFullYear(), yy: two(date.getFullYear() % 100), y: date.getFullYear(), MMMM: name({ month: 'long' }), MMM: name({ month: 'short' }), MM: two(date.getMonth() + 1), M: date.getMonth() + 1, dd: two(date.getDate()), d: date.getDate(), EEEE: name({ weekday: 'long' }), EEE: name({ weekday: 'short' }), E: name({ weekday: 'short' }), HH: two(hour), H: hour, hh: two(hour % 12 || 12), h: hour % 12 || 12, mm: two(date.getMinutes()), m: date.getMinutes(), ss: two(date.getSeconds()), s: date.getSeconds(), SSS: String(date.getMilliseconds()).padStart(3, '0'), a: hour < 12 ? 'AM' : 'PM' }
  return pattern.replace(/'([^']*)'|([a-zA-Z])\2*/g, (all, quoted) => (quoted !== undefined ? quoted : parts[all] ?? all))
}
/** A number by a pattern such as “#,##0.00 €”. */
export function patterned(value, pattern) {
  const [, before, core = '', after] = pattern.match(/^((?:'[^']*'|[^#0,.'])*)([#0,.]*)(.*)$/) ?? [], plain = text => text.replace(/'([^']*)'/g, '$1'), [whole, part = ''] = core.split('.'), isPercent = /%/.test(pattern.replace(/'[^']*'/g, ''))
  if (!core) return plain(pattern)
  const number = new Intl.NumberFormat('en-US', { useGrouping: whole.includes(','), minimumIntegerDigits: Math.max((whole.match(/0/g) ?? []).length, 1), minimumFractionDigits: (part.match(/0/g) ?? []).length, maximumFractionDigits: part.length }).format(Math.abs(isPercent ? value * 100 : value))
  return `${value < 0 ? '-' : ''}${plain(before)}${number}${plain(after)}`
}
export function large(value) {
  let size = Math.abs(value), at = 0
  while (size >= 1000 && at < 4) { size /= 1000; at++ }
  return `${value < 0 ? '-' : ''}${Number(size.toFixed(2))}${['', 'k', 'm', 'b', 't'][at]}`
}
/** How a side or a set of values writes its numbers. Gets the value and, for a list of names, its place. */
export function writerOf({ valueFormatter: how, valueFormatterPattern: pattern, valueFormatterLabels, since = 0, timeUnit = 'MILLISECONDS', locale } = {}, decimals = 0) {
  if (Array.isArray(how)) return (value, x = value) => { const at = Math.round(x); return at < 0 || at >= how.length || Math.abs(at - x) > 1e-6 ? '' : how[at] }
  if (how === 'largeValue') return large
  if (how === 'percent') return value => `${Math.round(value * 100)}%`
  if (how === 'date') return value => dated(since + value * units[timeUnit], pattern, locale)
  if (how === 'labelByXValue') return (_, x) => (valueFormatterLabels ?? []).find(one => one.x === x)?.label ?? ''
  if (how) return value => patterned(value, how)
  const format = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return value => format.format(value)
}
/** How far something that moves is, by the name of how it moves. */
export function eased(name = 'Linear', part) {
  const [, side, kind] = name.match(/^Ease(InOut|In|Out)(\w+)$/) ?? []
  if (!side) return part
  const into = { Quad: t => t ** 2, Cubic: t => t ** 3, Quart: t => t ** 4, Sine: t => 1 - Math.cos(t * Math.PI / 2), Expo: t => (t ? 2 ** (10 * (t - 1)) : 0), Circ: t => 1 - Math.sqrt(1 - t * t), Elastic: t => (t === 0 || t === 1 ? t : -(2 ** (10 * (t - 1))) * Math.sin((t - 1.075) * 2 * Math.PI / 0.3)), Back: t => t * t * (2.70158 * t - 1.70158), Bounce: t => 1 - bounce(1 - t) }[kind] ?? (t => t)
  return side === 'In' ? into(part) : side === 'Out' ? 1 - into(1 - part) : part < 0.5 ? into(part * 2) / 2 : 1 - into(2 - part * 2) / 2
}
function bounce(t) { for (const [at, middle, rest] of [[1 / 2.75, 0, 0], [2 / 2.75, 1.5 / 2.75, 0.75], [2.5 / 2.75, 2.25 / 2.75, 0.9375], [1, 2.625 / 2.75, 0.984375]]) if (t <= at) return 7.5625 * (t - middle) ** 2 + rest; return 1 }
