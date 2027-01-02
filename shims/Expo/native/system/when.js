// When a notification of the kind that iOS takes is due.

const units = ['year', 'month', 'day', 'weekday', 'weekdayOrdinal', 'weekOfMonth', 'hour', 'minute', 'second']
/** What Expo's own kinds are in iOS's parts of a date: months from 1, weekdays from Sunday, which is 1. */
export function parts(trigger) {
  const { type, value, month, dateComponents, ...rest } = trigger, all = type === 'calendar' ? { month, ...rest, ...dateComponents, ...value } : type === 'yearly' ? { month: month + 1, ...rest } : rest
  return Object.fromEntries(units.filter(unit => typeof all[unit] === 'number').map(unit => [unit, all[unit]]))
}

/** The first moment after `from` that has all of the parts. A part that is missing below one that isn't is 0. */
export function match(wanted, from) {
  const isDay = units.slice(0, 6).some(unit => unit in wanted), hours = 'hour' in wanted ? [wanted.hour] : isDay ? [0] : [...Array(24).keys()], minutes = 'minute' in wanted ? [wanted.minute] : isDay || 'hour' in wanted ? [0] : [...Array(60).keys()]
  const seconds = 'second' in wanted ? wanted.second : 0, start = new Date(from)
  for (let add = 0; add < 366 * 9; add++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + add), date = day.getDate()
    if ('year' in wanted && day.getFullYear() > wanted.year) return null
    const is = { year: day.getFullYear(), month: day.getMonth() + 1, day: date, weekday: day.getDay() + 1, weekdayOrdinal: Math.ceil(date / 7), weekOfMonth: Math.ceil((date + new Date(day.getFullYear(), day.getMonth(), 1).getDay()) / 7) }
    if (Object.keys(is).some(unit => unit in wanted && wanted[unit] !== is[unit])) continue
    for (const hour of hours) for (const minute of minutes) {
      const moment = new Date(day.getFullYear(), day.getMonth(), date, hour, minute, seconds).getTime()
      if (moment > from) return moment
    }
  }
  return null
}

export const repeats = ({ type, repeats: again }) => ['daily', 'weekly', 'monthly', 'yearly'].includes(type) || !!again
/** Milliseconds, or null if that is over or never. */
export function next(trigger, from, now = from) {
  if (!trigger || trigger.type === 'channel') return now
  if (trigger.type === 'timeInterval') return from + Math.max(trigger.seconds, 0) * 1000
  if (trigger.type === 'date') return trigger.timestamp > from ? trigger.timestamp : null
  return match(parts(trigger), from)
}
