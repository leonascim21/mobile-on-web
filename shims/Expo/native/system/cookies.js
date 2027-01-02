// The cookies of the app. A page may not see or send those of other websites, so these are kept apart from the browser's.
import { kept } from '../base'

const all = () => kept.get('cookies', []).filter(one => !one.expires || Date.parse(one.expires) > Date.now())
const isIn = (host, domain) => host === domain || (domain.startsWith('.') ? host.endsWith(domain) || host === domain.slice(1) : false)
/** Those a website would be sent. */
export function cookiesFor(address) {
  const { hostname, pathname, protocol } = new URL(address)
  return all().filter(one => isIn(hostname, one.domain) && (one.path === '/' || pathname === one.path || pathname.startsWith(one.path.endsWith('/') ? one.path : `${one.path}/`)) && (!one.secure || protocol === 'https:'))
}
export const everyCookie = all
export const putCookie = ({ name, value, path = '/', domain, version = '0', expires, secure = false, httpOnly = false }) => kept.set('cookies', [
  ...all().filter(one => one.name !== name || one.domain !== domain || one.path !== path),
  ...expires && Date.parse(expires) <= Date.now() ? [] : [{ name, value, path, domain, version, ...expires ? { expires } : {}, secure, httpOnly }],
])
/** Takes some away, and tells whether there were any. */
export function dropCookies(isOne) { const before = all(), after = before.filter(one => !isOne(one)); kept.set('cookies', after.length ? after : undefined); return after.length < before.length }

/** What a server says in “Set-Cookie”. Commas part the cookies, but are in dates too. */
export function parseCookies(text, address) {
  const { hostname, pathname } = new URL(address)
  return text.split(/,(?=\s*[^;,=\s]+=)/).flatMap(line => {
    const [first, ...rest] = line.split(';').map(one => one.trim()), at = first.indexOf('=')
    if (at < 1) return []
    const told = Object.fromEntries(rest.map(one => { const at = one.indexOf('='); return at < 0 ? [one.toLowerCase(), true] : [one.slice(0, at).toLowerCase(), one.slice(at + 1)] }))
    const end = told['max-age'] !== undefined ? Date.now() + Number(told['max-age']) * 1000 : Date.parse(told.expires), domain = told.domain ? `.${told.domain.replace(/^\./, '').toLowerCase()}` : hostname
    // A website only speaks for itself.
    if (!isIn(hostname, domain)) return []
    return [{ name: first.slice(0, at), value: first.slice(at + 1), domain, path: told.path?.startsWith?.('/') ? told.path : pathname.slice(0, pathname.lastIndexOf('/')) || '/', ...isNaN(end) ? {} : { expires: new Date(end).toISOString() }, secure: !!told.secure, httpOnly: !!told.httponly }]
  })
}
