// What a date picker counts with, apart from how it looks.

/** A date with the clock of another time zone: `zone` is its name or its minutes from UTC. `back` turns it into the real one again. */
export function inZone(date, zone, back = false) {
  if (zone == null || zone === '') return date
  let offset = zone
  if (typeof zone === 'string') {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(date).map(one => [one.type, +one.value]))
    offset = Math.round((Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(date / 1000) * 1000) / 60000)
  }
  return new Date(+date + (offset + date.getTimezoneOffset()) * (back ? -60000 : 60000))
}

export const daysIn = (year, month) => new Date(year, month + 1, 0).getDate()
/** The same day and time in another month or year, or the last day there is. */
export function moved(date, { year = date.getFullYear(), month = date.getMonth(), day = date.getDate(), hour = date.getHours(), minute = date.getMinutes() }) {
  return new Date(year, month, Math.min(day, daysIn(year, month)), hour, minute, date.getSeconds(), date.getMilliseconds())
}
export const startOf = date => new Date(date.getFullYear(), date.getMonth(), date.getDate())
/** How many days lie between two dates, also where clocks change. */
export const daysBetween = (from, to) => Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 864e5)
export const isSameDay = (a, b) => daysBetween(a, b) === 0
export const within = (date, min, max) => (min && date < min ? new Date(min) : max && date > max ? new Date(max) : date)

/** The weeks of a month, with nothing where another month's days would be. */
export function weeksOf(year, month, first = 0) {
  const cells = [...Array((new Date(year, month, 1).getDay() - first + 7) % 7).fill(null), ...Array.from({ length: daysIn(year, month) }, (_, day) => day + 1)], weeks = []
  while (cells.length) weeks.push([...cells.splice(0, 7), ...Array(7).fill(null)].slice(0, 7))
  return weeks
}
/** The first day of a week, 0 for Sunday. */
export function firstDay(locale) {
  try { const own = new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale); return (own.getWeekInfo?.() ?? own.weekInfo)?.firstDay % 7 || 0 } catch { return 0 }
}
export const isHalfDay = locale => /^h1[12]$/.test(new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle)
/** What a language starts a date with: day, month or year. */
export const orderOf = locale => new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' }).formatToParts(new Date(2000, 0, 1)).map(one => one.type).filter(type => ['day', 'month', 'year'].includes(type))
