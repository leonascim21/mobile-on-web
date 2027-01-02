// What the products of an app could be in the App Store, told from their ids: the real ones are only known to Apple.
const periods = [
  [/week|7_?days?|\b(?:1w|p1w|wk)\b/, 'P1W', 4.99], [/quarter|(?:3|three)_?months?|\b(?:3m|p3m)\b/, 'P3M', 19.99], [/half_?year|semi_?annual|(?:6|six)_?months?|\b(?:6m|p6m)\b/, 'P6M', 34.99],
  [/year|annual|(?:12|twelve)_?months?|\b(?:1y|p1y|yr|12m)\b/, 'P1Y', 59.99], [/month|30_?days?|\b(?:1m|p1m|mo)\b/, 'P1M', 9.99],
]
const lasting = /life_?time|forever|permanent|one_?time|unlock|remove_?ads|no_?ads|ad_?free/
const used = /coin|credit|gem|token|point|diamond|consum|pack|bundle|tip|donat|boost|hint|li(?:fe|ves)\b|energy|ticket/
const amount = (value, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value)
const units = { W: 'week', M: 'month', Y: 'year' }

/** How a price for some time reads, e.g. “$9.99 per month”. */
export const perTime = ({ priceString, period }) => {
  if (!period) return priceString
  const count = Number(period.slice(1, -1)), unit = units[period.at(-1)]
  return `${priceString} ${count === 1 ? `per ${unit}` : `every ${count} ${unit}s`}`
}
/** When the time of a subscription that started at `from` is over. */
export function endOf(from, period) {
  const date = new Date(from), count = Number(period.slice(1, -1))
  if (period.endsWith('W')) date.setDate(date.getDate() + 7 * count)
  else {
    const day = date.getDate()
    date.setMonth(date.getMonth() + count * (period.endsWith('Y') ? 12 : 1))
    // The 31st of a month without one is its last day.
    if (date.getDate() !== day) date.setDate(0)
  }
  return +date
}

/** `isSubscription` is what the app asked for, where it says so. */
export function productOf(id, { isSubscription, app = '' } = {}) {
  const words = id.toLowerCase().replace(/[^a-z0-9]+/g, '_'), spaced = words.replaceAll('_', ' ')
  const found = isSubscription === false ? undefined : periods.find(([looks]) => looks.test(words) || looks.test(spaced))
  const isLasting = lasting.test(words), isUsed = !isLasting && used.test(words)
  const period = isSubscription === false || (!isSubscription && (isLasting || (isUsed && !/subs/.test(words)))) ? null : found?.[1] ?? (isSubscription || /subs/.test(words) ? 'P1M' : null)
  const kind = period ? 'subscription' : isUsed ? 'consumable' : 'nonConsumable'
  const written = words.match(/(?:^|_)(\d{1,3})_(99|49|00|95)(?:_|$)/) ?? words.match(/(?:^|_)(\d{1,3})(99|49|95)(?:_|$)/)
  const count = Number(words.match(/\d+/)?.[0] ?? 0)
  const price = written ? Number(`${written[1]}.${written[2]}`) : period ? found?.[2] ?? 9.99 : isLasting && /life|forever|permanent/.test(words) ? 99.99
    : kind === 'nonConsumable' ? 4.99 : /large|big|huge|mega/.test(words) || count >= 1000 ? 9.99 : /medium/.test(words) || count >= 250 ? 4.99 : count >= 100 ? 1.99 : 0.99
  // com.acme.app.pro_monthly.999 → Pro Monthly
  const parts = id.split('.'), isReversed = /^(?:com|net|org|io|app|co|me|dev|ai)$/i.test(parts[0]) && parts.length > 2
  const named = (isReversed ? parts.slice(parts.length > 3 ? 3 : 2) : parts).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ').filter(word => word && !/^(?:rc|p?\d+[wmy])$/i.test(word) && !(written && (word === written[1] || word === written[2] || word === written[1] + written[2])))
  const title = named.map(word => word[0].toUpperCase() + word.slice(1)).join(' ') || app || id
  return { id, title, kind, period, price, currency: 'USD', priceString: amount(price), description: period ? `Everything in ${app || 'the app'}` : title }
}
export const money = amount
