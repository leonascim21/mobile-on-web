// What a phone gives an app and a web page doesn't: launch arguments, storage of its own, and a
// network that answers. Loaded before the app starts.

const defaults = 'swiftuiweb.defaults.standard'

/** `-key value` pairs, as UserDefaults reads them on a phone. */
export function argumentValues(list) {
  const values = {}
  for (let i = 0; i < list.length - 1; i++) {
    if (/^-[^-\d]/.test(list[i]) && !/^-[^-\d]/.test(list[i + 1])) values[list[i].slice(1)] = { string: { _0: list[++i] } }
  }
  return values
}

/**
 * Local storage for one demo. Demos on the same site don't see each other's data, launch arguments
 * win over saved settings without being saved themselves, and where a browser refuses storage
 * (some embedded pages) it lasts as long as the page.
 */
export function demoStorage(real, prefix, launch) {
  const memory = new Map()
  const values = argumentValues(launch)
  const read = key => (real ? real.getItem(prefix + key) : memory.get(key) ?? null)
  const parse = text => { try { return JSON.parse(text) ?? {} } catch { return {} } }
  const keys = () => real
    ? Array.from({ length: real.length }, (_, i) => real.key(i)).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length))
    : [...memory.keys()]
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
      if (real) real.setItem(prefix + key, String(text))
      else memory.set(key, String(text))
    },
    removeItem(key) { if (real) real.removeItem(prefix + key); else memory.delete(key) },
    clear() { for (const key of keys()) this.removeItem(key) },
  }
}

/** The saved answer for a request. `*` in its address stands for anything; without a `?` the query doesn't matter. */
export function answerFor(requests, url, method) {
  return requests.find(one => {
    if (one.method.toUpperCase() !== method.toUpperCase()) return false
    const pattern = one.url.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
    return new RegExp(`^${pattern}$`).test(one.url.includes('?') ? url : url.split('?')[0])
  })
}

/** `fetch` that only reaches this site. Everything else gets a saved answer or fails like a lost connection. */
export function demoFetch(real, requests, origin, base) {
  return async (input, options = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? input, base)
    if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return real(input, options)
    const method = options.method ?? input.method ?? 'GET'
    const answer = answerFor(requests, url.href, method)
    if (!answer) {
      console.warn(`[demo] No saved answer for ${method} ${url.href}`)
      throw new TypeError('This demo has no internet connection')
    }
    const file = await real(new URL(answer.file, base).href)
    const empty = [204, 205, 304].includes(answer.status)
    const response = new Response(empty ? null : await file.arrayBuffer(), {
      status: answer.status, headers: { 'content-type': file.headers.get('content-type') ?? 'application/octet-stream' },
    })
    Object.defineProperty(response, 'url', { value: url.href })
    return response
  }
}

/** Puts it all in place. `?args=-screen%20home` in the address wins over the demo's own arguments. */
export function install({ launch, requests }) {
  const asked = new URLSearchParams(location.search).get('args')
  const words = asked === null ? launch : asked.split(/\s+/).filter(Boolean)
  let real = null
  try { real = window.localStorage; real.getItem('') } catch { real = null }
  const storage = demoStorage(real, `${location.pathname.replace(/[^/]*$/, '')}:`, words)
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
  window.fetch = demoFetch(window.fetch.bind(window), requests, location.origin, document.baseURI)
  window.WebSocket = undefined
  return words
}
