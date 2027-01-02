// The native half of the cookie packages.
import { cookiesFor, dropCookies, everyCookie, parseCookies, putCookie } from '../native/system/cookies'
import { provide } from '../react-native/NativeModules'

const hostOf = address => { try { return new URL(address).hostname } catch { return '' } }
const check = address => { if (!hostOf(address)) throw new Error('Invalid URL: It may be missing a protocol (ex. http:// or https://).') }
// iOS writes the time with its zone.
const given = list => Object.fromEntries(list.map(one => [one.name, { ...one, ...one.expires ? { expires: one.expires.replace('Z', '+00:00') } : {} }]))

provide({
  RNCookieManagerIOS: {
    async set(address, { name, value, path, domain, version, expires, secure, httpOnly }) {
      check(address)
      const host = hostOf(address)
      if (domain && !host.includes(domain.replace(/^\./, ''))) throw new Error(`Cookie URL host ${host} and domain ${domain} mismatched. The cookie won't set correctly.`)
      const end = new Date(expires)
      putCookie({ name: String(name), value: String(value), path: path || '/', domain: domain || host, version: version ? String(version) : '0', ...expires && !isNaN(end) ? { expires: end.toISOString() } : {}, secure: !!secure, httpOnly: !!httpOnly })
      return true
    },
    async setFromResponse(address, text) { check(address); parseCookies(String(text), address).forEach(putCookie); return true },
    // A browser doesn't show “Set-Cookie” to the page, so there is nothing to find in the answer.
    async getFromResponse(address) { check(address); await window.fetch(address).catch(() => {}); return {} },
    async get(address) { check(address); return given(cookiesFor(address)) },
    getAll: async () => given(everyCookie()),
    async clearAll() { dropCookies(() => true); return true },
    async clearByName(address, name) { const host = hostOf(address); return dropCookies(one => one.name === name && (host === one.domain || host.endsWith(`.${one.domain.replace(/^\./, '')}`))) },
  },
})
