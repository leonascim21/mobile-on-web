// What a phone gives an app and a web page doesn't: launch arguments, storage of its own, and a
// network that answers. Loaded before the app starts. Also what keeps the app from talking to
// anyone but the servers it was built with (`live`), of which there are none unless asked for.

const defaults = 'swiftuiweb.defaults.standard'

/** A value of an argument, as UserDefaults saves it: a text, or a list such as `(de, "en")`. */
function savedValue(text) {
  const inside = /^\((.*)\)$/s.exec(text)?.[1]
  if (inside === undefined) return { string: { _0: text } }
  return { array: { _0: [...inside.matchAll(/"([^"]*)"|([^\s,]+)/g)].map(([, quoted, bare]) => ({ string: { _0: quoted ?? bare } })) } }
}

/** `-key value` pairs, as UserDefaults reads them on a phone. */
export function argumentValues(list) {
  const values = {}
  for (let i = 0; i < list.length - 1; i++) {
    if (/^-[^-\d]/.test(list[i]) && !/^-[^-\d]/.test(list[i + 1])) values[list[i].slice(1)] = savedValue(list[++i])
  }
  return values
}

/** The app's own name for a language that an address asks for: `de` for `de-AT`, if there is no other. Nothing for one that it isn't in. */
export function languageFor(asked, languages) {
  const plain = name => name.replaceAll('_', '-').toLowerCase()
  for (let wanted = plain(asked); wanted; wanted = wanted.replace(/(?:^|-)[^-]*$/, '')) {
    const found = languages.find(one => plain(one) === wanted)
    if (found) return found
  }
}

/** Dates and numbers are in this language too where the app asks for none, as on a phone. A browser takes its own for those, whatever the page says. */
export function speak(language, { Intl, Date, Number, BigInt, String } = globalThis) {
  // An empty list asks for none either, as in `toLocaleTimeString([], …)`.
  const own = asked => (asked === undefined || Array.isArray(asked) && !asked.length ? language : asked)
  for (const name of Object.getOwnPropertyNames(Intl)) {
    if (!Intl[name]?.supportedLocalesOf) continue
    const withOwn = ([asked, ...rest]) => [own(asked), ...rest]
    Intl[name] = new Proxy(Intl[name], { construct: (real, list, target) => Reflect.construct(real, withOwn(list), target), apply: (real, self, list) => Reflect.apply(real, self, withOwn(list)) })
    Object.defineProperty(Intl[name].prototype, 'constructor', { value: Intl[name], writable: true, configurable: true })
  }
  for (const [{ prototype }, ...names] of [[Date, 'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'], [Number, 'toLocaleString'], [BigInt, 'toLocaleString']]) for (const name of names) {
    const real = prototype[name]
    Object.defineProperty(prototype, name, { value(asked, look) { return real.call(this, own(asked), look) }, writable: true, configurable: true })
  }
  const { localeCompare } = String.prototype
  Object.defineProperty(String.prototype, 'localeCompare', { value(other, asked, look) { return localeCompare.call(this, other, own(asked), look) }, writable: true, configurable: true })
}

/**
 * Local storage for one demo. Demos on the same site don't see each other's data, launch arguments
 * win over saved settings without being saved themselves, and where a browser refuses storage
 * (some embedded pages) it lasts as long as the page.
 */
export function demoStorage(real, prefix, launch) {
  // What is kept here lasts as long as the page: everything where there is no storage, and what didn't fit any more.
  const memory = new Map()
  const values = argumentValues(launch)
  const read = key => memory.get(key) ?? (real ? real.getItem(prefix + key) : null)
  const parse = text => { try { return JSON.parse(text) ?? {} } catch { return {} } }
  const keys = () => [...new Set([
    ...real ? Array.from({ length: real.length }, (_, i) => real.key(i)).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)) : [],
    ...memory.keys(),
  ])]
  return {
    get length() { return keys().length },
    key: index => keys()[index] ?? null,
    getItem(key) {
      const text = read(key)
      if (key !== defaults || !Object.keys(values).length) return text
      return JSON.stringify({ ...parse(text), ...values })
    },
    setItem(key, text) {
      if (key === defaults) {
        const next = parse(text), before = parse(read(key))
        for (const name in values) {
          if (JSON.stringify(next[name]) !== JSON.stringify(values[name])) continue
          if (name in before) next[name] = before[name]
          else delete next[name]
        }
        text = JSON.stringify(next)
      }
      if (real) {
        try {
          real.setItem(prefix + key, String(text))
          memory.delete(key)
          return
        } catch (error) {
          // An app often stops when it can't save. This way only the next visit misses something.
          if (!memory.size) console.warn('[demo] This browser has no room for what the app saves. It is gone after a reload.', error)
        }
      }
      memory.set(key, String(text))
    },
    removeItem(key) {
      memory.delete(key)
      real?.removeItem(prefix + key)
    },
    clear() { for (const key of keys()) this.removeItem(key) },
  }
}

/** The same as an object whose properties are what is saved, which code goes through with `Object.keys`. */
export function withKeys(storage) {
  const isSaved = key => typeof key === 'string' && !(key in storage) && storage.getItem(key) !== null
  return new Proxy(storage, {
    get(target, key) { return isSaved(key) ? target.getItem(key) : typeof target[key] === 'function' ? target[key].bind(target) : target[key] },
    set(target, key, value) { target.setItem(key, value); return true },
    has: (target, key) => key in target || isSaved(key),
    deleteProperty(target, key) { target.removeItem(key); return true },
    ownKeys: target => Array.from({ length: target.length }, (_, index) => target.key(index)),
    getOwnPropertyDescriptor: (target, key) => (isSaved(key) ? { value: target.getItem(key), writable: true, enumerable: true, configurable: true } : undefined),
  })
}

/** An address as written, and as a browser writes it: with a `/` after the host, small letters in it, and no spaces. */
const spellings = address => { try { return [address, new URL(address).href] } catch { return [address] } }

/** The saved answer for a request. `*` in its address stands for anything; without a `?` the query doesn't matter. Only a path is for any host. */
export function answerFor(requests, url, method) {
  return requests.find(one => one.method.toUpperCase() === method.toUpperCase() && spellings(one.url).some(address => {
    const pattern = address.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
    return new RegExp(`^${address.startsWith('/') ? 'https?://[^/]+' : ''}${pattern}$`).test(address.includes('?') ? url : url.split('?')[0])
  }))
}

/** Whether a host is the computer the page is looked at on. */
function isLocal(host) { return /^(?:(?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(?::\d+)?$/.test(host) }

/** Whether an entry of `live` stands for a host. */
function covers({ host: entry }, host) { return entry === host || (entry.startsWith('*') && host.endsWith(entry.slice(1))) }

/**
 * The live servers that count on this page: none with `?live=0` in its address, and one on "localhost" only
 * where the page is on it as well, so that a published demo never calls a visitor's own computer.
 */
export function liveHosts(live, { search, host }) {
  return new URLSearchParams(search).get('live') === '0' ? [] : live.filter(one => !isLocal(one.host) || isLocal(host))
}

/**
 * A second security policy, on top of the one in app.html and stricter: of the site the demo is on it only
 * leaves the demo's own files. Frames inherit it, but a file of the demo that is shown in one doesn't: see `pageStart`.
 */
export function pagePolicy(live, base) {
  const site = new URL(base).host
  // Some hosts can't be written in a policy: one with an underscore, or an IPv6 address. There it is the whole site.
  const own = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*(?::\d+)?$/.test(site) ? new URL('app/', base).href.replace(/[;,]/g, part => encodeURIComponent(part)) : "'self'"
  const sources = list => list.flatMap(({ host }) => (isLocal(host) ? ['https', 'wss', 'http', 'ws'] : ['https', 'wss']).map(scheme => `${scheme}://${host}`))
  const from = (kind, list) => [`${kind}-src`, own, 'data:', 'blob:', ...sources(list)].join(' ')
  return [from('default', []), `script-src ${own} 'unsafe-inline' 'unsafe-eval'`, `style-src ${own} 'unsafe-inline'`,
    from('connect', live), from('img', live), from('media', live),
    // A sandboxed page of the same site could take its sandbox off. A policy can't leave one name out of a wildcard.
    from('frame', live.filter(one => !covers(one, site))),
    // A worker from a file has no policy at all, and one from a blob has that of its page. On a live site it would ask as the visitor.
    `worker-src ${live.some(one => covers(one, site)) ? "'none'" : 'data: blob:'}`, "form-action 'none'"].join('; ')
}

const told = new Set()
const once = text => { if (!told.has(text)) console.warn(text); told.add(text) }

/** Where an address leads on a live server, if it is one's. */
function findLive(live, url) {
  if (!/^(?:https?|wss?):$/.test(url.protocol)) return
  const one = live.find(({ host }) => host === url.host) ?? live.find(one => covers(one, url.host))
  if (!one) return
  const upgraded = !isLocal(url.host) && /^(?:http|ws):$/.test(url.protocol), place = new URL(url)
  if (upgraded) place.protocol = url.protocol === 'ws:' ? 'wss:' : 'https:'
  let authorization
  if (url.username || url.password) {
    let sign = `${url.username}:${url.password}`
    try { sign = decodeURIComponent(sign) } catch { /* As written, then. */ }
    authorization = `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(sign)))}`
  }
  place.username = place.password = place.hash = ''
  return { url: place.href, host: url.host, entry: one, cookies: one.cookies === true, upgraded, authorization }
}

/** What a server calls the kinds of web pages. One without such a name is only a file to most. */
const typeOf = name => (/\.s?html?$/i.test(name) ? 'text/html' : /\.xht(?:ml)?$/i.test(name) ? 'application/xhtml+xml' : /\.svg$/i.test(name) ? 'image/svg+xml' : /\.(?:xml|xslt?|rss|atom|rdf)$/i.test(name) ? 'application/xml' : 'application/octet-stream')

/**
 * What an address leads to: one of the demo's own files, a saved answer, a live server, or nothing. `pages` are the
 * files that the build closed in, for a browser to show. Who reads one gets it as it was: `text`, which is a `type`.
 */
function lookUp(requests, base, version, live = [], pages = []) {
  // Only this folder. The rest of the site can be the app's live server, with the visitor signed in.
  const files = new URL('app/', base).href, closed = new Set(pages)
  // With the build's version, so that a browser doesn't show a file it kept from another build.
  const own = url => {
    let name = url.pathname.slice(new URL(files).pathname.length)
    try { name = decodeURIComponent(name) } catch { /* As written, then. */ }
    if (version && !url.search) url.search = `?v=${version}`
    if (!closed.has(name)) return { url: url.href }
    const text = new URL(url)
    text.pathname = `${new URL(files).pathname}pages/${url.pathname.slice(new URL(files).pathname.length)}.txt`
    return { url: url.href, text: text.href, type: typeOf(name) }
  }
  return (address, method = 'GET') => {
    if (/^(?:data|blob):/i.test(address)) return { url: address }
    const url = new URL(address, base)
    if (url.href.startsWith(files)) return own(url)
    const found = findLive(live, url)
    // Also under the address that would be asked, or a saved answer could be missed for one written in another way.
    const answer = answerFor(requests, url.href, method) ?? (found && answerFor(requests, found.url, method))
    if (answer) return { ...own(new URL(answer.file, base)), answer, outside: url.href }
    if (found) {
      if (found.upgraded) once(`[demo] The app asks ${found.host} without encryption. A page can’t do that, so the demo uses https.`)
      return { url: found.url, live: found, outside: url.href }
    }
    if (counts.test(url.hostname)) return { outside: url.href, isCount: true }
    console.warn(`[demo] No saved answer for ${method} ${url.href}\n${url.host} isn’t a live server of this demo ("live" in mobile-on-web.json).`)
    return { outside: url.href }
  }
}

/** Who only counts what people do in an app. In a demo there is nothing to count, and an app doesn't say so. */
const counts = /(?:^|\.)(?:amplitude\.com|segment\.(?:io|com)|posthog\.com|mixpanel\.com|sentry\.io|appsflyer(?:sdk)?\.com|branch\.io|app-measurement\.com|google-analytics\.com|crashlytics\.com|datadoghq\.(?:com|eu)|bugsnag\.com|rudderlabs\.com|aptabase\.com)$/

const offline = () => Object.assign(new TypeError('This demo has no internet connection'), { name: 'Offline' })

const explained = new Set()
/** Says in the console why a live server's answer never came: a browser only tells that it didn't. */
async function explain(real, base, { url, host, cookies, upgraded }, method = 'GET', headers = new Headers()) {
  if (explained.has(host)) return
  explained.add(host)
  // This asks for something without an effect, and needs no permission because nothing of it can be read.
  const answers = await real(`${new URL(url).origin}/favicon.ico`, { mode: 'no-cors', credentials: 'omit', cache: 'no-store' }).then(() => true, () => false)
  if (!answers) return console.warn(`[demo] ${host} doesn’t answer.${upgraded ? ' The app asks it without encryption, and a page needs https.' : ''}`)
  const isFree = (name, value) => ['accept', 'accept-language', 'content-language'].includes(name)
    || (name === 'content-type' && /^(?:application\/x-www-form-urlencoded|multipart\/form-data|text\/plain)\s*(?:;|$)/i.test(value))
  const names = [...headers].filter(([name, value]) => !isFree(name, value)).map(([name]) => name)
  console.warn([
    `[demo] ${host} answers, but doesn’t let this page read it (CORS), or it sent the request on to a server that isn’t under "live". The server has to add:`,
    `Access-Control-Allow-Origin: ${globalThis.origin ?? new URL(base).origin}`,
    ...['GET', 'HEAD', 'POST'].includes(method) ? [] : [`Access-Control-Allow-Methods: ${method}`],
    ...names.length ? [`Access-Control-Allow-Headers: ${names.join(', ')}`] : [],
    ...cookies ? ['Access-Control-Allow-Credentials: true'] : [],
  ].join('\n  '))
}

/** A request to a live server, with what a browser would refuse or ask the server about first taken out. */
async function askLive(real, base, live, { headers: given, cache, method = 'GET', ...options }) {
  const headers = new Headers(given)
  const unsent = ['Cookie', 'Host', 'Origin', 'Referer', 'User-Agent'].filter(name => headers.has(name))
  if (unsent.length) once(`[demo] A browser doesn’t send these headers of the app to ${live.host}: ${unsent.join(', ')}`)
  headers.delete('user-agent')
  for (const name of ['cache-control', 'pragma']) if (headers.has(name)) { headers.delete(name); cache ??= 'no-cache' }
  if (live.authorization && !headers.has('authorization')) headers.set('authorization', live.authorization)
  try {
    // Never the browser's default: this can be the site the demo is on, with the visitor signed in.
    return await real(live.url, { ...options, method, headers, cache, credentials: live.cookies ? 'include' : 'omit' })
  } catch (error) {
    if (error.name === 'TypeError') explain(real, base, live, method.toUpperCase(), headers)
    throw error
  }
}

/** `fetch` that only reaches the demo's own files and live servers. Everything else gets a saved answer or fails like a lost connection. */
export function demoFetch(real, requests, base, version, live = [], pages = []) {
  const find = lookUp(requests, base, version, live, pages)
  return async (input, options = {}) => {
    const isRequest = typeof input === 'object' && 'url' in input
    const found = find(isRequest ? input.url : input, options.method ?? input.method), { outside, answer, url, text, type } = found
    if (!outside && !text) return real(isRequest ? input : url, options)
    if (found.live) {
      const { method, headers, signal } = input
      const body = isRequest && !['GET', 'HEAD'].includes(method) ? await input.arrayBuffer() : undefined
      return askLive(real, base, found.live, isRequest ? { method, headers, signal, body, ...options } : options)
    }
    if (found.isCount) return new Response('{"code":200}', { headers: { 'content-type': 'application/json' } })
    if (outside && !answer) throw offline()
    const file = await real(text ?? url), status = answer?.status ?? file.status, empty = [204, 205, 304].includes(status), body = empty ? null : await file.arrayBuffer()
    const response = new Response(body, {
      status, headers: { 'content-type': type ?? file.headers.get('content-type') ?? 'application/octet-stream', ...body && { 'content-length': String(body.byteLength) } },
    })
    Object.defineProperty(response, 'url', { value: outside ?? url })
    return response
  }
}

/** The same for pictures, sounds, videos and web pages, which an app loads by giving an element its address. */
export function demoSources(prototype, requests, base, version, live = [], real = fetch) {
  const find = lookUp(requests, base, version, live), isFrame = prototype === globalThis.HTMLIFrameElement?.prototype
  const { get, set } = Object.getOwnPropertyDescriptor(prototype, 'src')
  const place = (element, address) => {
    const { url = 'data:,', live: server } = find(address)
    if (!server) return url
    // On the demo's own site the frame's sandbox would be worth nothing.
    const { host: site } = new URL(base), { entry } = server
    if (isFrame && covers(entry, site)) {
      once(server.host === site ? `[demo] A web view can’t show ${site}, because the demo itself is on it.`
        : `[demo] A web view can’t show ${server.host}, because ${entry.host} under "live" is also the site the demo is on. List ${server.host} by itself as well.`)
      return 'data:,'
    }
    // Asked for with permission, to be drawn. One that was given up fails as well, but has another address by then.
    if (element.crossOrigin) element.addEventListener('error', () => { if (get.call(element) === url) explain(real, base, server) }, { once: true })
    return url
  }
  Object.defineProperty(prototype, 'src', {
    configurable: true, enumerable: true, get,
    set(address) {
      try { address = address && place(this, address) } catch { /* Not an address, which the element says itself. */ }
      set.call(this, address)
    },
  })
}

/** Stands in for a class that connects, and fails as one does without a connection. `closed` is what it calls that. */
function lostClass(closed) {
  const Lost = function () {
    const lost = Object.assign(new EventTarget(), { readyState: closed, send() {}, close() {} })
    setTimeout(() => {
      for (const event of [new Event('error'), Object.assign(new Event('close'), { code: 1006, reason: '', wasClean: false })]) {
        lost[`on${event.type}`]?.(event)
        lost.dispatchEvent(event)
      }
    })
    return lost
  }
  // Pages compare with these.
  return Object.assign(Lost, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: closed })
}

/**
 * WebRTC for an app that makes calls. No policy covers it, so its help servers have to be live ones as well. Without any
 * live server nobody can have brought the callers together, and a connection only reaches others on this page.
 */
export function demoCalls(Real, live) {
  const { prototype } = Real, { setLocalDescription, setRemoteDescription, addIceCandidate, setConfiguration } = prototype, mine = new Set()
  const isLive = address => { const host = /^(?:stun|turn)s?:(\[[^\]]*\]|[^:?]*)/.exec(address)?.[1]; return live.some(one => covers({ host: one.host.replace(/:\d+$/, '') }, host)) }
  const settle = options => ({
    ...options, iceServers: (options?.iceServers ?? []).flatMap(({ urls, url = urls, ...rest }) => {
      const all = [url].flat().filter(one => typeof one === 'string'), left = all.filter(isLive)
      for (const one of all) if (!left.includes(one)) once(`[demo] Calls go without ${one}, which isn’t a live server of this demo ("live" in mobile-on-web.json).`)
      return left.length ? [{ ...rest, urls: left }] : []
    }),
  })
  const keyOf = line => line.trim().replace(/^a=/, '').split(' ').slice(0, 6).join(' ')
  const may = line => live.length > 0 || mine.has(keyOf(line))
  // Lines end where the browser ends them. A pattern takes more for an end, and would leave the rest of such a line.
  const isCandidate = line => /^a=candidate:/i.test(line)
  const withoutOthers = ({ type, sdp }) => ({ type, sdp: sdp == null ? undefined : `${sdp}`.split('\n').filter(line => !isCandidate(line) || may(line)).join('\n') })
  const Calls = new Proxy(Real, {
    construct(_, [options], made) {
      const one = Reflect.construct(Real, [settle(options)], made)
      // Only what the browser itself found: an app can send such an event too.
      one.addEventListener('icecandidate', ({ isTrusted, candidate }) => { if (isTrusted && candidate?.candidate) mine.add(keyOf(candidate.candidate)) })
      return one
    },
  })
  Object.defineProperties(prototype, {
    constructor: { value: Calls },
    setConfiguration: { value(options) { return setConfiguration.call(this, settle(options)) } },
    setLocalDescription: { async value(description, ...rest) {
      await setLocalDescription.call(this, ...description ? [withoutOthers(description)] : [], ...rest)
      for (const line of this.localDescription?.sdp.split('\n') ?? []) if (isCandidate(line)) mine.add(keyOf(line))
    } },
    setRemoteDescription: { async value(description, ...rest) { return setRemoteDescription.call(this, withoutOthers(description), ...rest) } },
    addIceCandidate: { async value(given, ...rest) {
      if (!given) return addIceCandidate.call(this, given, ...rest)
      // Read once, so that what is looked at is what is used.
      const { candidate, sdpMid, sdpMLineIndex, usernameFragment } = given, line = `${candidate ?? ''}`
      if (!line || may(line)) return addIceCandidate.call(this, { candidate: line, sdpMid, sdpMLineIndex, usernameFragment }, ...rest)
    } },
  })
  return Calls
}

/** Ways out that no app needs. The first two aren’t even covered by a policy. */
function closeOthers(window, calls) {
  Object.defineProperty(window, 'RTCPeerConnection', { value: calls, writable: !!calls })
  for (const name of ['webkitRTCPeerConnection', 'WebTransport']) Object.defineProperty(window, name, { value: undefined })
}
/** The same, for what a page of the app may well use: it fails, but the page's script goes on. */
function loseOthers(window) {
  Object.defineProperty(window, 'EventSource', { value: lostClass(2) })
  Object.defineProperty(window.navigator, 'sendBeacon', { value: () => false })
}

/** Has every window that a page makes with its frames go through `lend`, and puts `first` in front of what they show. */
function wrapFrames(prototype, first, lend) {
  const page = Object.getOwnPropertyDescriptor(prototype, 'srcdoc')
  Object.defineProperty(prototype, 'srcdoc', { ...page, set(html) { page.set.call(this, first + html) } })
  const inside = Object.getOwnPropertyDescriptor(prototype, 'contentWindow'), file = Object.getOwnPropertyDescriptor(prototype, 'contentDocument')
  const get = function () {
    const found = inside.get.call(this)
    try { if (found && !found.fetch.lend) lend(found) } catch { /* A page of another site. */ }
    return found
  }
  Object.defineProperty(prototype, 'contentWindow', { ...inside, get })
  if (file) Object.defineProperty(prototype, 'contentDocument', { ...file, get() { get.call(this); return file.get.call(this) } })
}

/**
 * Closes the ways out of a web page of the app that no policy covers, also of the pages in it. `demo` has what its scripts
 * ask with: the demo's own, so that a saved answer wins there too and nobody's cookies are sent. Without it, a policy is
 * all there is. Like `startPage` and what they call, it goes into pages as text, and so knows nothing else of this file.
 */
function closePage(window, first, policy, demo) {
  const { document, XMLHttpRequest: Request, MutationObserver, URL: Address } = window
  // A browser can go on with the window of an empty frame for the page that comes into it.
  if (!window.fetch.lend) closeWindow(window, first, policy, demo)
  if (!MutationObserver) return

  const made = new Set(), start = /^(?:\s|<!-{2}[^]*?-->)*<!doctype[^>]*>/i
  const tend = () => {
    // They ask for pages before anyone opens them, also elsewhere.
    for (const rules of document.querySelectorAll('script[type=speculationrules]')) rules.remove()
    for (const frame of document.querySelectorAll('iframe')) {
      const html = frame.getAttribute('srcdoc'), address = frame.getAttribute('src') ?? ''
      if (html !== null) {
        if (!html.startsWith(first)) frame.srcdoc = html
      } else if (/^\s*(?:data|blob):/i.test(address) && !made.has(address)) {
        try {
          const request = new Request()
          request.open('GET', address, false)
          request.send()
          if (!/^text\/html/i.test(request.getResponseHeader('content-type'))) continue
          const text = request.responseText, before = start.exec(text)?.[0] ?? '', all = before + first + text.slice(before.length)
          const next = /^\s*blob/i.test(address) ? Address.createObjectURL(new window.Blob([all], { type: 'text/html;charset=utf-8' })) : `data:text/html;charset=utf-8,${encodeURIComponent(all)}`
          made.add(next)
          frame.src = next
        } catch { /* It is gone already, or the browser refuses it. */ }
      } else frame.contentWindow // Looking at it is enough.
    }
  }
  new MutationObserver(tend).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['srcdoc', 'src'] })
}

/** The part of it that a window needs once. */
function closeWindow(window, first, policy, demo) {
  const base = () => window.document.baseURI, whole = address => new URL(address, base()).href
  if (demo) {
    window.fetch = (input, options) => demo.fetch(typeof input === 'object' && 'url' in input ? input : whole(input), options)
    window.XMLHttpRequest = class extends demo.XMLHttpRequest { open(method, address, ...rest) { super.open(method, whole(address), ...rest) } }
    window.WebSocket = demo.WebSocket
    demo.loseOthers(window)
  }
  closeOthers(window)
  const lend = window.fetch.lend = inner => closePage(inner, first, policy, demo)
  lend.policy = policy
  wrapFrames(window.HTMLIFrameElement.prototype, first, lend)
  // On a phone nothing opens either, unless the app does it. A window of this site could be read, and an empty one asks what it likes.
  const { open } = window
  window.open = (address = '', target = '', ...rest) => {
    if (/^_(?:self|parent|top)$/i.test(target)) return open.call(window, address, target, ...rest)
    const place = new URL(address, base())
    if (/^https?:$/.test(place.protocol) && place.origin !== new URL(base()).origin && place.origin !== window.origin) open.call(window, place.href, target, 'noopener')
    return null
  }
  wrapWorkers(window, whole)
}

/**
 * Has every worker that a window or another worker makes from a file start from a blob. The policy of one from a file is the
 * file's own, which is none, and this one has its maker's. `whole` completes an address, which a blob can't.
 */
function wrapWorkers(window, whole) {
  const { Worker, URL: Address, Blob } = window
  if (Worker) window.Worker = class extends Worker {
    constructor(address, options) {
      const from = whole(address), here = JSON.stringify(from)
      const code = `{
  const whole = address => new URL(address, ${here}).href, known = input => typeof input === 'object' && 'url' in input ? input : whole(input)
  const load = importScripts, ask = fetch, { Request } = self, { open } = XMLHttpRequest.prototype
  self.importScripts = (...all) => load(...all.map(whole))
  self.fetch = (input, options) => ask(known(input), options)
  self.Request = class extends Request { constructor(input, options) { super(known(input), options) } }
  XMLHttpRequest.prototype.open = function (method, address, ...rest) { open.call(this, method, whole(address), ...rest) }
  Object.defineProperty(self, 'location', { value: new URL(${here}) })
  ;(${wrapWorkers})(self, whole)
}
` + (options?.type === 'module'
        ? `const held = [], hold = event => { event.stopImmediatePropagation(); held.push(event) }
addEventListener('message', hold)
await import(${here})
removeEventListener('message', hold)
for (const { data, ports } of held) dispatchEvent(new MessageEvent('message', { data, ports: [...ports] }))`
        : `importScripts(${here})`)
      super(/^(?:data|blob):/i.test(from) ? from : Address.createObjectURL(new Blob([code], { type: 'text/javascript' })), options)
    }
  }
}

/** What every web page of the app starts with. In a file of the demo `script` says how many folders called app are in its path. */
function startPage(script) {
  let lend, policy
  try { lend = parent.fetch.lend } catch { /* It is kept apart from the page it is in. */ }
  if (!/^https?:$/.test(location.protocol)) policy = lend ? undefined : 'connect-src data: blob:'
  else if (lend) ({ policy } = lend)
  else {
    // Opened by itself. Nobody knows here whether live servers count, so none does.
    try {
      const parts = location.href.split(/[?#]/)[0].split('/app/')
      policy = pagePolicy([], `${parts.slice(0, parts.length - 1 - script.dataset.folders).join('/app/')}/`)
    } catch { policy = "default-src data: blob: 'unsafe-inline'" }
  }
  if (policy) {
    const meta = document.createElementNS('http://www.w3.org/1999/xhtml', 'meta')
    meta.httpEquiv = 'Content-Security-Policy'
    meta.content = policy
    script.parentNode.append(meta)
  }
  script.remove()
  if (lend) lend(window)
  else closePage(window, `<script>${script.textContent}</` + 'script>', policy)
}

/**
 * The script that goes in front of every web page of the app. A page from a file has no policy but its own, wherever it is
 * opened, so the build puts this into those as well.
 */
export const pageStart = [isLocal, covers, pagePolicy, closeOthers, wrapFrames, wrapWorkers, closeWindow, closePage, startPage].map(one => `${one}`.replace(/^\s*\/\/.*\n/gm, '')).join('\n') + '\nstartPage(document.currentScript)'

/** Lends the demo to the app's own web pages, and to the frames it runs scripts in. `window` is the demo's own. */
export function demoFrames(prototype, window, policy) {
  const first = `<script>${pageStart}</` + 'script>', demo = {
    fetch: (...all) => window.fetch(...all), XMLHttpRequest: window.XMLHttpRequest, WebSocket: window.WebSocket ?? lostClass(3), loseOthers,
  }
  const lend = window.fetch.lend = inner => closePage(inner, first, policy, demo)
  lend.policy = policy
  wrapFrames(prototype, first, lend)
}

/** The same for `XMLHttpRequest`, with which the app reads what it can't wait for. */
export function demoXHR(prototype, requests, base, version, live = [], pages = []) {
  const find = lookUp(requests, base, version, live, pages), { open, send, abort } = prototype
  /** Requests that lead nowhere: whether the app waits for one, and then what ends it. */
  const lost = new WeakMap()
  const end = (request, last) => {
    lost.delete(request)
    Object.defineProperty(request, 'readyState', { value: 4, configurable: true })
    for (const name of ['readystatechange', last, 'loadend']) request.dispatchEvent(name === 'readystatechange' ? new Event(name) : new ProgressEvent(name))
  }
  prototype.open = function (method, address, ...rest) {
    let { url, text, type, answer, live: server } = find(address, method)
    clearTimeout(lost.get(this)?.timer)
    lost.delete(this)
    delete this.status
    delete this.readyState
    // To its own site a browser always sends the visitor's cookies with one of these.
    if (server && !server.cookies && server.host === new URL(base).host) {
      once(`[demo] Data(contentsOf:) can’t ask ${server.host} without the visitor’s cookies, because the demo itself is on it. Use URLSession, or "cookies": true.`)
      url = undefined
    }
    // It opens all the same, because an app expects no failure before it sends.
    if (!url) lost.set(this, { waits: rest.length > 0 && !rest[0] })
    open.call(this, url && !answer ? method : 'GET', text ?? url ?? 'data:,', ...rest)
    // Its own server calls it plain text. Who asks for another kind does so after this.
    if (type) this.overrideMimeType(type)
    if (answer) Object.defineProperty(this, 'status', { value: answer.status, configurable: true })
    if (server && url) {
      this.withCredentials = server.cookies
      if (server.authorization) this.setRequestHeader('authorization', server.authorization)
    }
  }
  prototype.send = function (body) {
    const one = lost.get(this)
    if (!one) return send.call(this, body)
    if (one.waits) throw offline()
    one.timer = setTimeout(() => end(this, 'error'))
  }
  prototype.abort = function () {
    const { timer } = lost.get(this) ?? {}
    if (!timer) return abort.call(this)
    clearTimeout(timer)
    end(this, 'abort')
  }
}

/** `WebSocket` for the live servers. To another server it fails as a lost connection does. Some code won't even start without one. */
export function demoSocket(Real, requests, base, live = []) {
  const find = lookUp(requests, base, undefined, live), Lost = lostClass(3)
  const Socket = function (address, protocols = []) {
    const { url, live: server } = find(address)
    return server ? new Real(url, protocols) : new Lost()
  }
  // The app's web pages compare with these.
  return Object.assign(Socket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })
}

/** A browser refuses to play before the visitor has touched the page, which a phone doesn't: what was refused starts at the first touch. Gives back what silences it all for good. */
export function demoPlayback(prototype, page) {
  const { play, pause } = prototype, waiting = new Set(), playing = new Set()
  let isOver = false
  // Also comes at the end of a sound. By then it can be playing again.
  const paused = ({ target }) => { if (target.paused) playing.delete(target) }
  prototype.play = function () {
    if (isOver) return Promise.resolve()
    waiting.add(this)
    this.addEventListener('pause', paused)
    return play.call(this).then(() => { waiting.delete(this); playing.add(this) }, error => {
      if (error.name === 'NotAllowedError') return
      waiting.delete(this)
      throw error
    })
  }
  prototype.pause = function () { waiting.delete(this); pause.call(this) }
  for (const event of ['pointerup', 'touchend', 'keydown']) page.addEventListener(event, () => { for (const one of waiting) one.play() }, { capture: true, passive: true })
  return () => {
    isOver = true
    // They aren't in the page, so this is the only list of them.
    for (const one of [...waiting, ...playing]) one.pause()
  }
}

/** Puts it all in place, and gives back the arguments and what silences the app. `?args=-screen%20home` in the address wins over the demo's own arguments, and `?lang=de` over its language. */
export function install({ launch, requests, version, language, live: built = [], pages = [], calls = false }) {
  const base = document.baseURI, live = liveHosts(built, location), policy = pagePolicy(live, base), real = window.fetch.bind(window)
  // First, because a frame made before it wouldn't have it.
  document.head.append(Object.assign(document.createElement('meta'), { httpEquiv: 'Content-Security-Policy', content: policy }))
  const query = new URLSearchParams(location.search), asked = query.get('args')
  const words = asked === null ? launch : asked.match(/\([^)]*\)|\S+/g) ?? []
  const assets = window.__swiftuiwebAssets, chosen = languageFor(query.get('lang') ?? '', assets?.localizations ?? []) ?? language
  // Not a saved setting, which the app's own choice of language would then never win over.
  if (chosen) assets.languages = [chosen]
  let kept = null
  try { kept = window.localStorage; kept.getItem('') } catch { kept = null }
  const storage = withKeys(demoStorage(kept, `${location.pathname.replace(/[^/]*$/, '')}:`, words))
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
  window.fetch = demoFetch(real, requests, base, version, live, pages)
  demoXHR(XMLHttpRequest.prototype, requests, base, version, live, pages)
  for (const { prototype } of [HTMLImageElement, HTMLMediaElement, HTMLIFrameElement]) demoSources(prototype, requests, base, version, live, real)
  // `new Audio(address)` doesn't pass through the element's own `src`.
  window.Audio = class extends Audio { constructor(address) { super(); if (address !== undefined) this.src = address } }
  const silence = demoPlayback(HTMLMediaElement.prototype, window)
  window.WebSocket = demoSocket(window.WebSocket, requests, base, live)
  closeOthers(window, calls && window.RTCPeerConnection ? demoCalls(window.RTCPeerConnection, live) : undefined)
  loseOthers(window)
  demoFrames(HTMLIFrameElement.prototype, window, policy)
  return { args: words, silence }
}
