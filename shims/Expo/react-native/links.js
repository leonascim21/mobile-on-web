// What an address is for, and the addresses of the app itself: `gallery://photos/3?big=1`.

export function validate(url) {
  if (typeof url !== 'string') throw new Error(`Invalid URL: should be a string. Was: ${url}`)
  if (!url) throw new Error('Invalid URL: cannot be empty')
}

const schemeOf = url => /^([a-z][\w+.-]*):/i.exec(url)?.[1].toLowerCase()
// What every iPhone has an app for. Others, such as WhatsApp, a phone may not have, and most apps then open a website.
const phones = ['app-prefs', 'app-settings', 'calshow', 'contact', 'facetime', 'facetime-audio', 'facetime-prompt', 'ibooks', 'maps', 'mailto', 'message', 'mobilenotes', 'music', 'photos-redirect', 'podcasts', 'shareddocuments', 'shortcuts', 'sms', 'tel', 'telprompt', 'videos', 'webcal', 'x-apple-health', 'x-apple-reminderkit']
/** What opening it does: "web" is a page for a new tab, "own" goes to this app, "phone" to one of Apple's. Nothing if no app takes it. */
export function kindOf(url, own = []) {
  const scheme = schemeOf(url)
  if (!scheme) return undefined
  if (own.some(one => one.toLowerCase() === scheme)) return 'own'
  if (/^(?:https?|itms(?:-apps?|-appss)?)$/.test(scheme)) return 'web'
  return phones.includes(scheme) ? 'phone' : undefined
}
/** The page that a browser can open for it: the App Store has one for what its own scheme opens. */
export const pageOf = url => url.replace(/^itms(?:-apps?|-appss)?:/i, 'https:')

const decoded = text => { try { return decodeURIComponent(text) } catch { return text } }
/** The address of a screen: `gallery://photos/3`. */
export const make = (scheme, path = '', { queryParams = {}, isTripleSlashed = false } = {}) => {
  const query = new URLSearchParams(Object.entries(queryParams ?? {}).filter(([, value]) => value != null).map(([name, value]) => [name, String(value)])).toString()
  return encodeURI(`${scheme}://${isTripleSlashed && !path.startsWith('/') ? '/' : ''}${!isTripleSlashed && path.startsWith('/') && path.length > 1 ? path.slice(1) : path}`) + (query && `?${query}`)
}
/** Its parts. As on a phone, the first part of the path of an app's own address is its `hostname`. */
export function parse(url) {
  const [, scheme, hostname, path, query] = /^(?:([a-z][\w+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?/i.exec(url)
  return {
    hostname: hostname ? decoded(hostname.replace(/^.*@|:\d+$/g, '')) : null, path: path.replace(/^\//, '') || (scheme ? null : url),
    queryParams: Object.fromEntries(new URLSearchParams(query ?? '')), scheme: scheme?.toLowerCase() ?? null,
  }
}
