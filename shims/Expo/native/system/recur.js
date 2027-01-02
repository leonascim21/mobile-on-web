// When an event that comes back does so.

const day = 86400000
/** The starts of an event between two moments, in milliseconds. `rule` is Expo's recurrence rule, or nothing. */
export function starts(start, length, rule, from, to) {
  if (!rule?.frequency) return start < to && start + length >= from ? [start] : []
  const { frequency, interval = 1, occurrence, daysOfTheWeek, daysOfTheMonth, monthsOfTheYear } = rule, end = Math.min(to, rule.endDate ? new Date(rule.endDate).getTime() + 1 : Infinity), first = new Date(start), found = []
  const at = (year, month, date) => new Date(year, month, date, first.getHours(), first.getMinutes(), first.getSeconds()).getTime()
  const weekdays = daysOfTheWeek?.map(one => ({ day: one.dayOfTheWeek - 1, week: one.weekNumber }))
  /** All days of one turn of the rule, in order. */
  const turn = step => {
    const date = first.getDate(), month = first.getMonth(), year = first.getFullYear()
    if (frequency === 'daily') return [at(year, month, date + step * interval)]
    if (frequency === 'weekly') return (weekdays?.map(one => one.day) ?? [first.getDay()]).sort().map(one => at(year, month, date - first.getDay() + one + step * interval * 7))
    const months = frequency === 'yearly' ? (monthsOfTheYear?.map(one => one - 1) ?? [month]).map(one => [year + step * interval, one]) : [[year, month + step * interval]]
    return months.flatMap(([y, m]) => {
      const last = new Date(y, m + 1, 0).getDate()
      if (weekdays) {
        const fits = Array.from({ length: last }, (_, index) => index + 1).filter(one => weekdays.some(({ day: wanted, week }) => new Date(y, m, one).getDay() === wanted && (!week || (week > 0 ? Math.ceil(one / 7) === week : Math.ceil((last - one + 1) / 7) === -week))))
        return fits.map(one => at(y, m, one))
      }
      return (daysOfTheMonth ?? [date]).map(one => (one < 0 ? last + 1 + one : one)).filter(one => one <= last).sort((a, b) => a - b).map(one => at(y, m, one))
    })
  }
  let count = 0
  for (let step = 0; step < 20000; step++) {
    const all = turn(step)
    if (new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7).getTime() + step * interval * { daily: 1, weekly: 7, monthly: 28, yearly: 365 }[frequency] * day >= end) break
    for (const one of all) {
      if (one < start) continue
      if (one >= end || (occurrence && count >= occurrence)) return found
      count++
      if (one + length >= from) found.push(one)
    }
  }
  return found
}
