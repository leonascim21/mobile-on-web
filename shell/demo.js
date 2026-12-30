// What a phone gives an app and a web page doesn't: launch arguments, storage of its own, and a
// network that answers. Loaded before the app starts.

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

/** An address as written, and as a browser writes it: with a `/` after the host, small letters in it, and no spaces. */
const spellings = address => { try { return [address, new URL(address).href] } catch { return [address] } }

/** The saved answer for a request. `*` in its address stands for anything; without a `?` the query doesn't matter. */
export function answerFor(requests, url, method) {
  return requests.find(one => one.method.toUpperCase() === method.toUpperCase() && spellings(one.url).some(address => {
    const pattern = address.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
    return new RegExp(`^${pattern}$`).test(address.includes('?') ? url : url.split('?')[0])
  }))
}

/** What an address leads to: one of the demo's own files, a saved answer, or nothing. */
function lookUp(requests, base, version) {
  // Only this folder. The rest of the site can be the app's live server, with the visitor signed in.
  const files = new URL('app/', base).href
  // With the build's version, so that a browser doesn't show a file it kept from another build.
  const own = url => {
    if (version && !url.search) url.search = `?v=${version}`
    return { url: url.href }
  }
  return (address, method = 'GET') => {
    if (/^(?:data|blob):/i.test(address)) return { url: address }
    const url = new URL(address, base)
    if (url.href.startsWith(files)) return own(url)
    const answer = answerFor(requests, url.href, method)
    if (answer) return { ...own(new URL(answer.file, base)), answer, outside: url.href }
    console.warn(`[demo] No saved answer for ${method} ${url.href}`)
    return { outside: url.href }
  }
}

/** `fetch` that only reaches the demo's own files. Everything else gets a saved answer or fails like a lost connection. */
export function demoFetch(real, requests, base, version) {
  const find = lookUp(requests, base, version)
  return async (input, options = {}) => {
    const isRequest = typeof input === 'object' && 'url' in input
    const { outside, answer, url } = find(isRequest ? input.url : input, options.method ?? input.method)
    if (!outside) return real(isRequest ? input : url, options)
    if (!answer) throw new TypeError('This demo has no internet connection')
    const file = await real(url)
    const empty = [204, 205, 304].includes(answer.status)
    const response = new Response(empty ? null : await file.arrayBuffer(), {
      status: answer.status, headers: { 'content-type': file.headers.get('content-type') ?? 'application/octet-stream' },
    })
    Object.defineProperty(response, 'url', { value: outside })
    return response
  }
}

/** The same for pictures, sounds, videos and web pages, which an app loads by giving an element its address. */
export function demoSources(prototype, requests, base, version) {
  const find = lookUp(requests, base, version)
  const { get, set } = Object.getOwnPropertyDescriptor(prototype, 'src')
  Object.defineProperty(prototype, 'src', {
    configurable: true, enumerable: true, get,
    set(address) {
      try { address = address && (find(address).url ?? 'data:,') } catch { /* Not an address, which the element says itself. */ }
      set.call(this, address)
    },
  })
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
export function install({ launch, requests, version, language }) {
  const query = new URLSearchParams(location.search), asked = query.get('args')
  const words = asked === null ? launch : asked.match(/\([^)]*\)|\S+/g) ?? []
  const assets = window.__swiftuiwebAssets, chosen = languageFor(query.get('lang') ?? '', assets?.localizations ?? []) ?? language
  // Not a saved setting, which the app's own choice of language would then never win over.
  if (chosen) assets.languages = [chosen]
  let real = null
  try { real = window.localStorage; real.getItem('') } catch { real = null }
  const storage = demoStorage(real, `${location.pathname.replace(/[^/]*$/, '')}:`, words)
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
  window.fetch = demoFetch(window.fetch.bind(window), requests, document.baseURI, version)
  for (const { prototype } of [HTMLImageElement, HTMLMediaElement, HTMLIFrameElement]) demoSources(prototype, requests, document.baseURI, version)
  // `new Audio(address)` doesn't pass through the element's own `src`.
  window.Audio = class extends Audio { constructor(address) { super(); if (address !== undefined) this.src = address } }
  const silence = demoPlayback(HTMLMediaElement.prototype, window)
  window.WebSocket = undefined
  return { args: words, silence }
}
