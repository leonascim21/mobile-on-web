import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answerFor, argumentValues, demoFetch, demoSocket, demoSources, demoStorage, demoPlayback, demoXHR, install, languageFor, liveHosts, pagePolicy, pageStart, speak, withKeys } from '../shell/demo.js'
import { readConfig } from '../src/config.ts'
import { policyFor } from '../src/live.ts'
import { closedPage, closePages } from '../src/pages.ts'
import { serve } from '../src/preview.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))

const text = (value: string) => ({ string: { _0: value } })
/** Enough of the browser's own storage. */
function fakeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() { return map.size }, key: i => [...map.keys()][i] ?? null, getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value) }, removeItem: key => { map.delete(key) }, clear: () => map.clear(),
  }
}

test('reads launch arguments as a phone does', () => {
  expect(argumentValues(['-screen', 'home', 'loose', '-flag', '-offset', '-3'])).toEqual({ screen: text('home'), offset: text('-3') })
  expect(argumentValues(['-AppleLanguages', '(de, "en")', '-none', '()', '-open', '(a'])).toEqual({ AppleLanguages: { array: { _0: [text('de'), text('en')] } }, none: { array: { _0: [] } }, open: text('(a') })
})

test('takes the language from the address, if the app has it', () => {
  const languages = ['de', 'en', 'pt_BR', 'zh-Hans']
  expect(['de', 'DE', 'de-AT', 'pt-br', 'zh-Hans-CN', 'zh-TW', 'fr', '', '-'].map(one => languageFor(one, languages))).toEqual(['de', 'de', 'de', 'pt_BR', 'zh-Hans', undefined, undefined, undefined, undefined])
  const chosen = (search: string, language?: string) => {
    vi.stubGlobal('location', { search, pathname: '/app.html', host: 'example.com' })
    vi.stubGlobal('document', { baseURI: 'https://example.com/', head: { append: () => {} }, createElement: () => ({}) })
    vi.stubGlobal('window', { __swiftuiwebAssets: { localizations: languages }, localStorage: fakeStorage(), fetch, addEventListener: () => {}, navigator: {} })
    for (const name of ['HTMLImageElement', 'HTMLMediaElement', 'HTMLIFrameElement']) vi.stubGlobal(name, class { get src() { return '' } set src(_) {} get srcdoc() { return '' } set srcdoc(_) {} get contentWindow() { return null } })
    vi.stubGlobal('Audio', class {})
    vi.stubGlobal('XMLHttpRequest', class { open() {} send() {} })
    const { args } = install({ launch: ['-a', 'b'], requests: [], version: '1', language })
    const { languages: found } = (window as any).__swiftuiwebAssets
    vi.unstubAllGlobals()
    return [found, args]
  }
  const usual = ['-a', 'b']
  expect(chosen('?lang=de-CH')).toEqual([['de'], usual])
  expect(chosen('?lang=de', 'en')).toEqual([['de'], usual])
  expect(chosen('?lang=fr', 'en')).toEqual([['en'], usual])
  expect(chosen('?lang=fr')).toEqual([undefined, usual])
  expect(chosen('?args=-AppleLanguages%20(de,%20"en")%20-x%201')).toEqual([undefined, ['-AppleLanguages', '(de, "en")', '-x', '1']])
})

test('dates and numbers are in the language of the phone', () => {
  const realm = runInNewContext('({ Intl, Date, Number, BigInt, String, run: text => eval(text) })')
  speak('de', realm)
  const day = 'new Date(2026, 6, 1)', long = "{ month: 'long' }"
  expect([`${day}.toLocaleDateString(undefined, ${long})`, `${day}.toLocaleDateString([], ${long})`, `${day}.toLocaleDateString('en', ${long})`, `new Intl.DateTimeFormat([], ${long}).format(${day})`, `Intl.DateTimeFormat('fr', ${long}).format(${day})`, '(1234.5).toLocaleString()', 'new Intl.NumberFormat().resolvedOptions().locale', 'new Intl.NumberFormat() instanceof Intl.NumberFormat', "'ä'.localeCompare('z')"].map(realm.run))
    .toEqual(['Juli', 'Juli', 'July', 'Juli', 'juillet', '1.234,5', 'de', true, -1])
})

test('launch arguments win over saved settings without being saved', () => {
  const key = 'swiftuiweb.defaults.standard', real = fakeStorage()
  const plain = demoStorage(real, '/a/:', []), storage = demoStorage(real, '/a/:', ['-screen', 'home'])
  plain.setItem(key, JSON.stringify({ screen: text('old'), name: text('Leo') }))
  const seen = JSON.parse(storage.getItem(key)!)
  expect(seen).toEqual({ screen: text('home'), name: text('Leo') })
  storage.setItem(key, JSON.stringify({ ...seen, name: text('Mia') }))
  expect(JSON.parse(plain.getItem(key)!)).toEqual({ screen: text('old'), name: text('Mia') })
})

test.each([['the browser’s storage', true], ['no storage', false]])('keeps demos apart, with %s', (_, hasReal) => {
  const real = hasReal ? fakeStorage() : null
  const one = demoStorage(real, '/one/:', []), two = demoStorage(real, '/two/:', [])
  one.setItem('a', '1')
  two.setItem('a', '2')
  two.setItem('b', '3')
  expect([one.getItem('a'), two.getItem('a'), one.length, two.length, two.key(1)]).toEqual(['1', '2', 1, 2, 'b'])
  two.clear()
  expect([one.getItem('a'), two.length]).toEqual(['1', 0])
})

test('what only counts visitors is answered without asking anyone', async () => {
  const real = vi.fn(), warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), ask = demoFetch(real, [], 'https://a.test/demo/', '1')
  expect(await (await ask('https://us.i.posthog.com/batch/', { method: 'POST', body: '{}' })).json()).toEqual({ code: 200 })
  await expect(ask('https://notposthog.com/')).rejects.toThrow('no internet')
  expect([real.mock.calls.length, warn.mock.calls.length]).toEqual([0, 1])
  warn.mockRestore()
})

test('what is saved can be gone through like the properties of an object', () => {
  const storage = withKeys(demoStorage(fakeStorage(), '/a/:', []))
  storage.setItem('b', '1')
  storage.c = '2'
  expect(Object.keys(storage).sort()).toEqual(['b', 'c'])
  expect([storage.b, storage['c'], storage.length, 'b' in storage, 'd' in storage, storage.d]).toEqual(['1', '2', 2, true, false, undefined])
  delete storage.b
  expect([storage.getItem('b'), { ...storage }]).toEqual([null, { c: '2' }])
})

test('keeps what a full storage refuses until the page goes', () => {
  const real = fakeStorage(), warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), storage = demoStorage(real, '/a/:', [])
  storage.setItem('a', '1')
  const setItem = real.setItem
  real.setItem = () => { throw new Error('full') }
  storage.setItem('a', '2')
  storage.setItem('b', '3')
  expect([storage.getItem('a'), storage.getItem('b'), storage.length, real.getItem('/a/:a')]).toEqual(['2', '3', 2, '1'])
  expect(warn).toHaveBeenCalledOnce()
  storage.removeItem('b')
  expect([storage.getItem('b'), storage.length]).toEqual([null, 1])
  // Once there is room again it is kept as before.
  real.setItem = setItem
  storage.setItem('a', '4')
  expect([storage.getItem('a'), real.getItem('/a/:a')]).toEqual(['4', '4'])
  storage.clear()
  expect([storage.getItem('a'), storage.length]).toEqual([null, 0])
  warn.mockRestore()
})

test('answers requests from saved files and lets nothing else out', async () => {
  mkdirSync(join(folder, 'app'))
  writeFileSync(join(folder, 'app/items.json'), '[1]')
  const { url, server } = await serve(folder)
  const real = vi.fn(fetch), warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const go = demoFetch(real, [
    { url: 'https://api.example.com/items/*', method: 'GET', status: 201, file: 'app/items.json' },
    { url: 'https://api.example.com/items/*', method: 'DELETE', status: 204, file: 'app/items.json' },
  ], url, 'abc')
  const answer = await go('https://api.example.com/items/7?page=2')
  expect([answer.status, answer.url, await answer.json()]).toEqual([201, 'https://api.example.com/items/7?page=2', [1]])
  expect((await go('https://api.example.com/items/7', { method: 'DELETE' })).status).toBe(204)
  expect((await go(`${url}app/items.json`)).status).toBe(200)
  // Every file comes with the build's version, unless its address says something already.
  expect(real.mock.calls.map(([where]) => String(where).slice(url.length))).toEqual(['app/items.json?v=abc', 'app/items.json?v=abc', 'app/items.json?v=abc'])
  expect(await (await go(`${url}app/items.json?b`)).json()).toEqual([1])
  expect(real.mock.lastCall![0]).toBe(`${url}app/items.json?b`)
  expect(await (await go('data:,hi')).text()).toBe('hi')
  for (const [outside, options] of [['https://api.example.com/items/7', { method: 'POST' }], ['https://apiXexample.com/items/7', {}]] as const) {
    await expect(go(outside, options)).rejects.toThrow('no internet connection')
  }
  expect(warn).toHaveBeenCalledTimes(2)
  expect(real.mock.calls.every(([where]) => !String(where).startsWith('https:'))).toBe(true)
  warn.mockRestore()
  server.close()
})

test('requests to the site the demo is on don’t reach it either', async () => {
  const real = vi.fn(async (_: unknown) => new Response('[1]')), warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const go = demoFetch(real as unknown as typeof fetch, [
    { url: 'https://myapp.com/api/items', method: 'GET', status: 200, file: 'app/requests/1.json' },
    { url: 'https://*', method: 'GET', status: 404, file: 'app/requests/2.json' },
  ], 'https://myapp.com/demo/app.html', 'abc')
  expect((await go('https://myapp.com/api/items')).status).toBe(200)
  expect((await go('/api/other')).status).toBe(404)
  // The demo's own files are never answered, whatever is in the list.
  expect((await go('app/assets/a.json')).status).toBe(200)
  await expect(go('https://myapp.com/api/items/5', { method: 'DELETE' })).rejects.toThrow('no internet connection')
  expect(real.mock.calls.map(([where]) => where)).toEqual(['requests/1', 'requests/2', 'assets/a'].map(name => `https://myapp.com/demo/app/${name}.json?v=abc`))
  expect(warn).toHaveBeenCalledOnce()
  warn.mockRestore()
})

test.each([
  ['https://api.example.com', 'https://api.example.com'], ['https://API.Example.com/a', 'https://api.example.com/a'], ['https://api.example.com:443/a', 'https://api.example.com/a'],
  ['https://bücher.example/a', 'https://bücher.example/a'], ['https://api.example.com/ü b?q=c d', 'https://api.example.com/ü b?q=c d'], ['https://api.example.com?q=1', 'https://api.example.com?q=1'],
  ['https://*', 'https://api.example.com/a'], ['https://api.example.com*', 'https://api.example.com/a'], ['*/a', 'https://api.example.com/a'], ['/a', 'https://api.example.com/a?q=1'],
])('finds the saved answer for %s', (url, asked) => {
  const answer = { url, method: 'GET', status: 200, file: 'a' }
  expect(answerFor([answer], new URL(asked).href, 'GET')).toBe(answer)
  expect(answerFor([answer], 'http://other.example/b', 'GET')).toBeUndefined()
})

test('answers pictures from saved files too', () => {
  class Picture { #src = ''; get src() { return this.#src } set src(value) { this.#src = String(value) } }
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  demoSources(Picture.prototype, [{ url: 'https://pics.example.com/*', method: 'GET', status: 200, file: 'app/requests/1.png' }], 'https://me.example/demo/app.html', 'abc')
  const load = (src: string) => Object.assign(new Picture(), { src }).src
  expect(load('https://pics.example.com/cat.png?w=2')).toBe('https://me.example/demo/app/requests/1.png?v=abc')
  expect(load('https://me.example/demo/app/assets/a.png')).toBe('https://me.example/demo/app/assets/a.png?v=abc')
  for (const same of ['', 'data:image/png;base64,AA', 'blob:https://me.example/1', 'https://[']) expect(load(same)).toBe(same)
  expect(warn).not.toHaveBeenCalled()
  // Nothing a browser can load, also where the page's security policy would let it.
  for (const lost of ['https://other.example/a.png', 'https://me.example/a.png', '/demo/b.png']) expect(load(lost)).toBe('data:,')
  expect(warn).toHaveBeenCalledTimes(3)
  warn.mockRestore()
})

test('sounds, videos and web pages don’t reach the site the demo is on either', async () => {
  // As in a browser, an address given to the constructor goes around the element's own `src`.
  const makeElement = () => class { #src; constructor(src = '') { this.#src = src } get src() { return this.#src } set src(value) { this.#src = value } play() {} pause() {} }
  const HTMLImageElement = makeElement(), HTMLIFrameElement = makeElement(), HTMLMediaElement = makeElement(), Audio = HTMLMediaElement
  const fetched: string[] = []
  const window: Record<string, any> = Object.assign(new EventTarget(), { fetch: async (url: string) => { fetched.push(url) }, Audio, localStorage: null })
  const head: { httpEquiv: string, content: string }[] = [], navigator = { sendBeacon() {} }, EventSource = class {}
  // What a frame shows, and the window in it.
  Object.defineProperties(HTMLIFrameElement.prototype, { srcdoc: { configurable: true, get() { return this.html }, set(html) { this.html = html } }, contentWindow: { configurable: true, get() { return this.inner ??= { RTCPeerConnection: 1, fetch() {}, navigator: {}, HTMLIFrameElement: { prototype: Object.create(HTMLIFrameElement.prototype, Object.getOwnPropertyDescriptors(HTMLIFrameElement.prototype)) }, document: { baseURI: 'https://me.example/demo/app/assets/Page/' } } } } })
  Object.assign(window, { navigator, XMLHttpRequest: class {}, EventSource, WebSocket: class {}, RTCPeerConnection: class {} })
  const browser = {
    window, navigator, HTMLImageElement, HTMLMediaElement, HTMLIFrameElement, Audio, XMLHttpRequest: class { open() {} send() {} }, location: { search: '', host: 'me.example', pathname: '/demo/app.html' },
    document: { baseURI: 'https://me.example/demo/app.html', createElement: () => ({}), head: { append: (one: typeof head[number]) => head.push(one) } },
  }
  for (const [name, value] of Object.entries(browser)) vi.stubGlobal(name, value)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  install({ launch: [], requests: [], version: 'abc' })
  for (const make of [(src: string) => Object.assign(new HTMLIFrameElement(), { src }), (src: string) => Object.assign(new HTMLMediaElement(), { src }), (src: string) => new window.Audio(src)]) {
    expect(make('https://me.example/terms').src).toBe('data:,')
    expect(make('app/assets/a').src).toBe('https://me.example/demo/app/assets/a?v=abc')
  }
  expect(new window.Audio().src).toBe('')
  expect(warn).toHaveBeenCalledTimes(3)
  expect(head).toEqual([{ httpEquiv: 'Content-Security-Policy', content: pagePolicy([], 'https://me.example/demo/app.html') }])
  const frame = Object.assign(new HTMLIFrameElement(), { srcdoc: '<!doctype html><p>Hi' }) as unknown as { srcdoc: string, contentWindow: any }
  expect(frame.srcdoc).toBe(`<script>${pageStart}</script><!doctype html><p>Hi`)
  const inner = frame.contentWindow
  expect(inner).toMatchObject({ RTCPeerConnection: undefined })
  // What pages use fails without stopping them.
  const heard: string[] = []
  for (const Connection of [inner.WebSocket, inner.EventSource]) new Connection('https://api.example.com/').onerror = () => heard.push('error')
  expect([inner.navigator.sendBeacon('https://api.example.com/', ''), heard]).toEqual([false, []])
  await new Promise(resolve => setTimeout(resolve))
  expect(heard).toEqual(['error', 'error'])
  await inner.fetch('room.js')
  expect(fetched.at(-1)).toBe('https://me.example/demo/app/assets/Page/room.js?v=abc')
  await expect(inner.fetch('https://me.example/api')).rejects.toThrow('no internet connection')
  expect(window.RTCPeerConnection).toBeUndefined()
  expect(new window.WebSocket('wss://api.example.com/').readyState).toBe(3)
  warn.mockRestore()
  vi.unstubAllGlobals()
})

test('serves only the demo’s folder', async () => {
  writeFileSync(join(folder, 'index.html'), 'hi')
  const { url, server } = await serve(folder)
  expect(await (await fetch(url)).text()).toBe('hi')
  for (const path of ['missing', '..%2f..%2fetc%2fpasswd', '%E0%A4%A']) expect((await fetch(url + path)).ok, path).toBe(false)
  server.close()
})

test('reads mobile-on-web.json and says what is wrong with it', () => {
  const file = join(folder, 'mobile-on-web.json')
  const reading = (json: object | string) => { writeFileSync(file, typeof json === 'string' ? json : JSON.stringify(json)); return () => readConfig(folder) }
  expect(readConfig(folder)).toEqual({ arguments: [], overrides: new Map(), requests: [], live: [] })
  writeFileSync(join(folder, 'a.json'), '')
  const config = reading({ overrides: { 'App/A.swift': 'a.json', 'B.swift': null }, requests: [{ url: 'https://x', file: 'a.json' }] })()
  expect(config.overrides).toEqual(new Map([['App/A.swift', join(folder, 'a.json')], ['B.swift', null]]))
  expect(config.requests).toEqual([{ url: 'https://x', method: 'GET', status: 200, file: join(folder, 'a.json') }])
  expect(reading({ language: 'de' })().language).toBe('de')
  expect(reading({ language: ['de'] })).toThrow('"language" should be text')
  expect(reading({ argument: [] })).toThrow('no setting called "argument"')
  expect(reading({ arguments: '-a b' })).toThrow('should be a list')
  expect(reading({ overrides: { 'A.swift': 'gone.swift' } })).toThrow('doesn’t exist')
  expect(reading('{')).toThrow('mobile-on-web.json')
  for (const json of ['null', '[]', '"a"']) expect(reading(json)).toThrow('settings between { and }')
  expect(reading({ overrides: ['A.swift'] })).toThrow('"overrides" should have')
  const request = { url: 'https://x', file: 'a.json' }
  expect(reading({ requests: [request, { ...request, method: 5 }] })).toThrow('the "method" of request 2 should be text')
  for (const status of ['200', 99, 600, 200.5]) expect(reading({ requests: [{ ...request, status }] })).toThrow('the "status" of request 1')
  expect(reading({ requests: [null] })).toThrow('request 1 needs a "url"')
  expect(reading({ requests: [{ ...request, metod: 'DELETE' }] })).toThrow('request 1 has no setting called "metod"')
  expect(() => readConfig(folder, join(folder, 'other.json'))).toThrow('There is no file')
})

test('what a browser won’t play yet starts at the first touch, unless it was stopped', async () => {
  let allowed = false
  const played: string[] = []
  class Media extends EventTarget {
    name: string
    constructor(name: string) { super(); this.name = name }
    async play() { if (!allowed) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); played.push(this.name) }
    pause() {}
  }
  const page = new EventTarget(), music = new Media('music'), stopped = new Media('stopped')
  demoPlayback(Media.prototype, page)
  await Promise.all([music.play(), stopped.play()])
  stopped.pause()
  allowed = true
  page.dispatchEvent(new Event('pointerup'))
  await new Promise(resolve => setTimeout(resolve))
  page.dispatchEvent(new Event('pointerup'))
  expect(played).toEqual(['music'])
})

test('all sound ends with the app, and nothing starts again', async () => {
  class Media extends EventTarget {
    paused = true
    async play() { this.paused = false }
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
  }
  const stop = demoPlayback(Media.prototype, new EventTarget())
  const music = new Media(), again = new Media(), over = new Media()
  await Promise.all([music.play(), again.play(), over.play()])
  over.pause()
  // The browser tells of a pause a moment later.
  again.paused = false
  again.dispatchEvent(new Event('pause'))
  const pause = vi.spyOn(over, 'pause')
  stop()
  await music.play()
  expect([music.paused, again.paused]).toEqual([true, true])
  expect(pause).not.toHaveBeenCalled()
})

const me = 'https://me.example/demo/app.html'
const host = (name: string, cookies = false) => ({ host: name, cookies })
/** What a demo sends for one request of the app, and what it says in the console. */
async function ask(address: string, options: RequestInit = {}, live = [host('api.example.com')], requests: Parameters<typeof demoFetch>[1] = [], base = me) {
  const sent: { url: string, options: RequestInit, headers: Record<string, string> }[] = []
  const real = async (url: unknown, given: RequestInit = {}) => { sent.push({ url: String(url), options: given, headers: Object.fromEntries(new Headers(given.headers)) }); return new Response('[1]') }
  const answer = await demoFetch(real as typeof fetch, requests, base, 'abc', live)(address, options).then(one => one.status, (error: Error) => error.name)
  return { sent, answer }
}
const listen = () => { const said: string[] = []; const spy = vi.spyOn(console, 'warn').mockImplementation(text => { said.push(text) }); return { said, stop: () => spy.mockRestore() } }

test('reads live hosts as a browser writes them, and nothing that could change the page’s policy', () => {
  const file = join(folder, 'mobile-on-web.json'), reading = (live: unknown) => { writeFileSync(file, JSON.stringify({ live })); return readConfig(folder).live }
  expect(reading(['API.Example.com', '*.example.org', 'localhost:3000', 'bücher.example', 'a.com:443', 'a.com:8443', '127.0.0.1:80', 'api.example.com'])).toEqual(
    ['api.example.com', '*.example.org', 'localhost:3000', 'xn--bcher-kva.example', 'a.com', 'a.com:8443', '127.0.0.1:80'].map(name => host(name)))
  expect(reading([{ host: 'api.me.com', cookies: true }, { host: 'b.com' }])).toEqual([host('api.me.com', true), host('b.com')])
  for (const wrong of ['https://a.com', 'a.com/v1', '*', '*.com', '*.*.com', 'a.*.com', '*.localhost', '10.0.0.1', '*.0.0.1', '1.2', '[::1]', 'com', 'a.com.', 'a..com', 'u@a.com', 'a.com; script-src *', "a.com 'unsafe-eval'", 'a.com,b.com', 'a.com;', 'a.com?x', '', 5, null, [], {}]) {
    expect(() => reading([wrong]), String(wrong)).toThrow('"live" should have hosts such as')
  }
  for (const shared of ['*.github.io', '*.Vercel.app', '*.s3.amazonaws.com', '*.co.uk', '*.com.au', '*.herokuapp.com:8443']) expect(() => reading([shared]), shared).toThrow('stands for servers of anyone who gets a name there')
  expect(() => reading(['*.netlify.app'])).toThrow('Name your own, such as "my-app.netlify.app"')
  for (const fine of ['my-app.vercel.app', 'shop.co.uk', '*.shop.co.uk', '*.co.example', '*.example.io']) expect(reading([fine]), fine).toEqual([host(fine)])
  expect(() => reading('a.com')).toThrow('"live" should be a list')
  expect(() => reading([{ host: 'a.com', cookie: true }])).toThrow('a.com under "live" has no setting called "cookie"')
  expect(() => reading([{ host: 'a.com', cookies: 'yes' }])).toThrow('"cookies" of a.com should be true or false')
})

test('the page’s policy lets nothing more in without live hosts, and never code from one', () => {
  const closed = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src data: blob:"
  expect(policyFor([])).toBe(closed)
  const rules = (policy: string) => new Map(policy.split('; ').map(rule => [rule.split(' ')[0]!, rule.split(' ').slice(1)]))
  const open = rules(policyFor([host('api.example.com'), host('localhost:3000')]))
  for (const [kind, sources] of rules(closed)) expect(open.get(kind)).toEqual(sources)
  expect([...open.keys()].slice(4)).toEqual(['connect-src', 'img-src', 'media-src', 'frame-src'])
  expect(open.get('connect-src')).toEqual(["'self'", 'data:', 'blob:', 'https://api.example.com', 'wss://api.example.com', 'https://localhost:3000', 'wss://localhost:3000', 'http://localhost:3000', 'ws://localhost:3000'])

  // The one the page adds itself only has the demo's folder of its site.
  const added = rules(pagePolicy([host('api.example.com'), host('me.example')], 'https://me.example/a;b,c/app.html?live=1'))
  expect([...added.values()].flat()).not.toContain("'self'")
  // A worker of a page would ask that site as the visitor.
  for (const [kind, sources] of added) expect(sources[0], kind).toBe(['form-action', 'worker-src'].includes(kind) ? "'none'" : 'https://me.example/a%3Bb%2Cc/app/')
  expect(added.get('script-src')).toEqual(['https://me.example/a%3Bb%2Cc/app/', "'unsafe-inline'", "'unsafe-eval'"])
  expect(added.get('connect-src')).toContain('https://me.example')
  expect(added.get('frame-src')!.slice(3)).toEqual(['https://api.example.com', 'wss://api.example.com'])
  expect(pagePolicy([], me)).not.toContain('example.com')
  expect(rules(pagePolicy([], me)).get('worker-src')).toEqual(['data:', 'blob:'])
  // Nor in a frame by way of a wildcard.
  const wild = rules(pagePolicy([host('*.me.example'), host('api.me.example')], 'https://demo.me.example/app.html'))
  expect(wild.get('frame-src')!.slice(3)).toEqual(['https://api.me.example', 'wss://api.me.example'])
  expect(wild.get('connect-src')).toContain('https://*.me.example')
  // An address that a policy can't have.
  for (const odd of ['http://my_app.me.example/demo/app.html', 'http://[::1]:8000/app.html']) expect(rules(pagePolicy([], odd)).get('default-src'), odd).toEqual(["'self'", 'data:', 'blob:'])
  for (const fine of ['http://192.0.2.7:80/', 'http://localhost:3000/', 'https://xn--bcher-kva.example/']) expect(pagePolicy([], fine)).toContain(`default-src ${new URL('app/', fine).href} `)
})

test('live servers are off with ?live=0, and one on localhost only counts there', () => {
  const live = [host('api.example.com'), host('localhost:3000'), host('127.0.0.1:81')], names = (page: string) => liveHosts(live, new URL(page)).map(one => one.host)
  expect(names('https://me.example/app.html')).toEqual(['api.example.com'])
  expect(names('https://localhost.example/app.html')).toEqual(['api.example.com'])
  for (const page of ['http://127.0.0.1:8080/app.html', 'http://localhost/app.html', 'http://demo.localhost:1/app.html?live=1']) expect(names(page)).toHaveLength(3)
  for (const page of ['https://me.example/app.html?live=0', 'http://localhost/app.html?args=a&live=0']) expect(names(page)).toEqual([])
})

test('without live hosts nothing but the demo’s own files is asked for', async () => {
  const { stop } = listen()
  for (const address of ['https://api.example.com/a', 'http://api.example.com', 'https://me.example/api', '/api', 'ws://api.example.com', 'http://localhost:3000/']) {
    expect(await ask(address, {}, [])).toEqual({ sent: [], answer: 'Offline' })
  }
  stop()
})

test('only listed hosts are live, and own files and saved answers win over them', async () => {
  const { said, stop } = listen(), live = [host('api.example.com'), host('*.example.org'), host('me.example')]
  const requests = [{ url: 'https://api.example.com/items/*', method: 'DELETE', status: 403, file: 'app/requests/1.json' }]
  const where = async (address: string, method = 'GET') => { const { sent, answer } = await ask(address, { method }, live, requests); return sent[0]?.url ?? answer }
  expect(await where('https://api.example.com/items/1?a=b#c')).toBe('https://api.example.com/items/1?a=b')
  // Also when the app writes the address in a way that is only made right on its way out.
  for (const same of ['https://api.example.com/items/1', 'http://api.example.com/items/1', 'https://u:p@api.example.com/items/1', 'https://API.example.com:443/items/1#x']) {
    expect(await where(same, 'DELETE'), same).toBe('https://me.example/demo/app/requests/1.json?v=abc')
    expect((await ask(same, { method: 'delete' }, live, requests)).answer, same).toBe(403)
  }
  expect(await where('app/assets/a.json')).toBe('https://me.example/demo/app/assets/a.json?v=abc')
  expect(await where('https://a.b.example.org/x')).toBe('https://a.b.example.org/x')
  for (const other of ['https://example.org/', 'https://badexample.org/', 'https://api.example.com.evil.example/', 'https://api.example.com:8443/', 'https://api.example.com@evil.example/', 'ftp://api.example.com/']) {
    expect(await where(other), other).toBe('Offline')
    expect(said.at(-1)).toContain(`No saved answer for GET ${new URL(other).href}\n`)
  }
  stop()
})

test('a live request goes out without the visitor’s own sign-in and what a browser refuses', async () => {
  const { said, stop } = listen()
  const [first] = (await ask('http://api.example.com/a', { headers: { 'User-Agent': 'App/1', 'Cache-Control': 'no-store', Cookie: 'a=1', 'X-Key': 'k' }, credentials: 'include' })).sent
  expect([first!.url, first!.options.credentials, first!.options.cache, first!.options.method]).toEqual(['https://api.example.com/a', 'omit', 'no-cache', 'GET'])
  expect(first!.headers).toEqual({ cookie: 'a=1', 'x-key': 'k' })
  expect(said).toEqual([expect.stringContaining('api.example.com without encryption'), expect.stringMatching(/to api\.example\.com: Cookie, User-Agent$/)])
  await ask('http://api.example.com/b', { headers: { 'User-Agent': 'App/1', Cookie: 'a=1' } })
  expect(said).toHaveLength(2)
  // Also where the server is the site the demo is on.
  expect((await ask('https://me.example/api', {}, [host('me.example')])).sent[0]!.options.credentials).toBe('omit')
  // The exact host's own setting counts before one with a star.
  expect((await ask('https://api.example.com/a', { cache: 'reload' }, [host('*.example.com'), host('api.example.com', true)])).sent[0]!.options).toMatchObject({ credentials: 'include', cache: 'reload' })
  const signed = await ask('https://jo%40a:p%C3%A9@api.example.com/a')
  expect([signed.sent[0]!.url, signed.sent[0]!.headers.authorization]).toEqual(['https://api.example.com/a', `Basic ${Buffer.from('jo@a:pé').toString('base64')}`])
  expect((await ask('https://u:p@api.example.com/a', { headers: { Authorization: 'Bearer x' } })).sent[0]!.headers.authorization).toBe('Bearer x')
  expect((await ask('http://localhost:3000/a', {}, [host('localhost:3000')], [], 'http://localhost:8080/app.html')).sent[0]!.url).toBe('http://localhost:3000/a')
  expect(await ask('https://api.example.com/a', { headers: { 'bad name': 'x' } })).toEqual({ sent: [], answer: 'TypeError' })
  stop()
})

test('says once in the console why a live server can’t be read', async () => {
  const { said, stop } = listen(), wait = () => new Promise(resolve => setTimeout(resolve))
  const asked: [string, RequestInit][] = []
  let probe: () => Promise<Response> = async () => new Response('')
  const real = (async (url: string, options: RequestInit) => { asked.push([url, options]); if (url.endsWith('/favicon.ico')) return probe(); throw new TypeError('Failed to fetch') }) as typeof fetch
  const go = demoFetch(real, [], me, 'abc', [host('one.example', true), host('two.example')])
  for (let i = 0; i < 2; i++) await expect(go('https://one.example/a/b', { method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: '*/*', 'X-Key': 'k' } })).rejects.toThrow('Failed to fetch')
  await wait()
  expect(asked.map(([url]) => url)).toEqual(['https://one.example/a/b', 'https://one.example/favicon.ico', 'https://one.example/a/b'])
  expect(asked[1]![1]).toMatchObject({ mode: 'no-cors', credentials: 'omit' })
  expect(said).toHaveLength(1)
  expect(said[0]!.split('\n').slice(1).map(line => line.trim())).toEqual(['Access-Control-Allow-Origin: https://me.example', 'Access-Control-Allow-Methods: PUT', 'Access-Control-Allow-Headers: content-type, x-key', 'Access-Control-Allow-Credentials: true'])
  // The app has its error long before the server says anything.
  let give = () => {}
  probe = () => new Promise((_, fail) => { give = () => fail(new TypeError('no')) })
  await expect(go('http://two.example/')).rejects.toThrow('Failed to fetch')
  expect(said).toHaveLength(2)
  give()
  await wait()
  expect(said[2]).toBe('[demo] two.example doesn’t answer. The app asks it without encryption, and a page needs https.')
  // What the app stopped itself needs no words.
  const stopped = demoFetch((async () => { throw new DOMException('', 'AbortError') }) as typeof fetch, [], me, 'abc', [host('three.example')])
  await expect(stopped('https://three.example/')).rejects.toThrow()
  await wait()
  expect(said).toHaveLength(3)
  stop()
})

test('live pictures and web pages load from their address, but never the demo’s own site in a frame', async () => {
  const { said, stop } = listen()
  const make = () => class { #src = ''; crossOrigin: string | null = null; failed = () => {}; get src() { return this.#src } set src(value) { this.#src = value } addEventListener(_: string, run: () => void) { this.failed = run } }
  const Picture = make(), HTMLIFrameElement = make(), asked: string[] = []
  vi.stubGlobal('HTMLIFrameElement', HTMLIFrameElement)
  const real = (async (url: string) => { asked.push(url); return new Response('') }) as typeof fetch
  for (const { prototype } of [Picture, HTMLIFrameElement]) demoSources(prototype, [], me, 'abc', [host('pics.example'), host('me.example'), host('*.example')], real)
  vi.unstubAllGlobals()
  const picture = Object.assign(new Picture(), { crossOrigin: 'anonymous' })
  picture.src = 'http://pics.example/a.png'
  expect(picture.src).toBe('https://pics.example/a.png')
  expect(Object.assign(new HTMLIFrameElement(), { src: 'https://pics.example/page' }).src).toBe('https://pics.example/page')
  expect(Object.assign(new HTMLIFrameElement(), { src: 'https://me.example/page' }).src).toBe('data:,')
  expect(said.at(-1)).toContain('me.example, because the demo itself is on it')
  // A wildcard that is also the demo's own site.
  expect(Object.assign(new HTMLIFrameElement(), { src: 'https://other.example/page' }).src).toBe('data:,')
  expect(said.at(-1)).toContain('List other.example by itself')
  expect(Object.assign(new Picture(), { src: 'https://other.example/a.png' }).src).toBe('https://other.example/a.png')
  const failed = picture.failed
  picture.src = ''
  failed()
  expect(asked).toEqual([])
  picture.src = 'https://pics.example/b.png'
  picture.failed()
  await new Promise(resolve => setTimeout(resolve))
  expect(asked).toEqual(['https://pics.example/favicon.ico'])
  expect(said.at(-1)).toContain('pics.example answers, but')
  stop()
})

test('a request the app waits for opens in any case, and only sends what is allowed', () => {
  const { stop } = listen(), opened: unknown[][] = [], sent: unknown[] = []
  class Request { status = 0; withCredentials?: boolean; open(...all: unknown[]) { opened.push(all) } send(body: unknown) { sent.push(body) } setRequestHeader(...all: unknown[]) { opened.push(all) } }
  demoXHR(Request.prototype, [{ url: 'https://api.example.com/saved', method: 'GET', status: 404, file: 'app/requests/1.json' }], me, 'abc', [host('api.example.com'), host('me.example')])
  const go = (address: string, method = 'GET') => { const one = new Request(); (one.open as (...all: unknown[]) => void)(method, address, false); one.send(1); return one }
  go('app/assets/a')
  expect(go('https://api.example.com/saved').status).toBe(404)
  expect(go('https://u:p@api.example.com/b', 'POST').withCredentials).toBe(false)
  expect(opened).toEqual([['GET', 'https://me.example/demo/app/assets/a?v=abc', false], ['GET', 'https://me.example/demo/app/requests/1.json?v=abc', false], ['POST', 'https://api.example.com/b', false], ['authorization', 'Basic dTpw']])
  for (const lost of ['https://other.example/', 'https://me.example/api']) expect(() => go(lost), lost).toThrow('no internet connection')
  expect(opened.slice(4)).toEqual([['GET', 'data:,', false], ['GET', 'data:,', false]])
  expect(sent).toHaveLength(3)
  stop()
})

test('a request nobody waits for fails later, as without a connection, and can be stopped before', async () => {
  const { stop } = listen(), sent: unknown[] = []
  vi.stubGlobal('ProgressEvent', Event)
  class Request extends EventTarget { get readyState() { return 1 } status = 0; open() {} send(body: unknown) { sent.push(body) } abort() { sent.push('abort') } }
  demoXHR(Request.prototype, [], me, 'abc')
  const heard: string[] = []
  const go = (address: string) => {
    const one = new Request()
    for (const name of ['readystatechange', 'error', 'abort', 'loadend']) one.addEventListener(name, () => heard.push(`${name} ${one.readyState}`))
    ;(one.open as (...all: unknown[]) => void)('GET', address)
    one.send(1)
    return one
  }
  const wait = () => new Promise(resolve => setTimeout(resolve, 5))
  const lost = go('https://other.example/')
  expect(heard).toEqual([])
  await wait()
  expect(heard.splice(0)).toEqual(['readystatechange 4', 'error 4', 'loadend 4'])
  go('https://other.example/').abort()
  await wait()
  expect(heard.splice(0)).toEqual(['readystatechange 4', 'abort 4', 'loadend 4'])
  expect(sent).toEqual([])
  // The same one can be used again.
  ;(lost.open as (...all: unknown[]) => void)('GET', 'app/assets/a')
  lost.send(2)
  lost.abort()
  await wait()
  expect([lost.readyState, sent, heard]).toEqual([1, [2, 'abort'], []])
  vi.unstubAllGlobals()
  stop()
})

test('a web page among the files is closed in, and read as it was', async () => {
  const app = join(folder, 'app'), write = (name: string, content: string | Uint8Array) => { mkdirSync(join(app, name, '..'), { recursive: true }); writeFileSync(join(app, name), content) }
  const page = '\n<!-- mine -->\n<!DOCTYPE html PUBLIC "x">\n<html><body><script>1</script><p>ü $& <\/p>', drawing = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'
  write('assets/Page/app/room.html', page)
  write('assets/old.htm', Buffer.from('<meta charset="iso-8859-1">é', 'latin1'))
  write('assets/a.svg', drawing)
  write('assets/b.svg', '<?xml version="1.0" encoding="UTF-8"?><?xml-stylesheet href="https://a.example/x.css"?>\n<!DOCTYPE svg [<!ENTITY a "b>">]><svg xmlns="http://www.w3.org/2000/svg" data-a="/>"><script>1</script></svg>')
  write('assets/room.js', '1')
  write('assets/Names.html/a.txt', 'a folder')
  write('requests/1.html', '<p>saved')
  write('fonts/a.html', 'not of the app')
  const live = [host('api.example.com')], names = closePages(app, live), policy = `<meta http-equiv="Content-Security-Policy" content="${policyFor(live)}"`
  expect(names).toEqual(['assets/Page/app/room.html', 'assets/b.svg', 'assets/old.htm', 'requests/1.html'])
  const read = (name: string) => readFileSync(join(app, name), 'utf8')
  const start = (type: string, folders: number) => `\uFEFF${type}<meta charset="utf-8">${policy}><script data-folders="${folders}">${pageStart}</script><script>document.currentScript.remove();document.write("`
  expect(read(names[0]!).startsWith(start('<!DOCTYPE html PUBLIC "x">', 1))).toBe(true)
  // Nothing of the page's own is there for the browser to see before it is closed in.
  expect(read(names[0]!).match(/<\/?\w+/g)).toEqual(['<meta', '<meta', '<script', ...pageStart.match(/<\/?\w+/g) ?? [], '</script', '<script', '</script'])
  expect(JSON.parse(read(names[0]!).split('document.write(')[1]!.replace(/\)<\/script>$/, ''))).toBe(page)
  expect(read('assets/old.htm')).toContain('\\u003cmeta charset=\\"iso-8859-1\\">é')
  expect(read('assets/b.svg')).toBe(`\uFEFF\n<!DOCTYPE svg [<!ENTITY a "b>">]><svg xmlns="http://www.w3.org/2000/svg" data-a="/>"><head xmlns="http://www.w3.org/1999/xhtml">${policy}/><script data-folders="0"><![CDATA[${pageStart}]]></script></head><script>1</script></svg>`)
  expect(read('assets/a.svg')).toBe(drawing)
  expect(closedPage('assets/c.svg', Buffer.from('<svg onload="x()"'), [])).toBe('<none/>')
  expect(pageStart).not.toMatch(/<\/script|<!--|\]\]>/)
  expect(names.map(name => existsSync(join(app, 'pages', `${name}.txt`)))).toEqual([true, true, true, true])
  expect(read('pages/assets/Page/app/room.html.txt')).toBe(page)

  const { url, server } = await serve(folder), requests = [{ url: 'https://help.example.com/*', method: 'GET', status: 200, file: 'app/requests/1.html' }]
  const go = demoFetch(fetch, requests, url, 'abc', [], names), text = async (address: string) => { const answer = await go(address); return [answer.status, answer.url, answer.headers.get('content-type'), await answer.text()] }
  expect(await text(`${url}app/assets/Page/app/room.html`)).toEqual([200, `${url}app/assets/Page/app/room.html?v=abc`, 'text/html', page])
  expect((await text('app/assets/b.svg')).slice(2)).toEqual(['image/svg+xml', read('pages/assets/b.svg.txt')])
  expect(await text('https://help.example.com/faq')).toEqual([200, 'https://help.example.com/faq', 'text/html', '<p>saved'])
  const opened: unknown[][] = [], Request = class { open(...all: unknown[]) { opened.push(all) } overrideMimeType(type: string) { opened.push([type]) } send() {} }
  demoXHR(Request.prototype, requests, url, 'abc', [], names)
  new Request().open('GET', 'app/assets/old.htm', false)
  expect(opened).toEqual([['GET', `${url}app/pages/assets/old.htm.txt?v=abc`, false], ['text/html']])
  // A frame gets the closed one.
  class Frame { #src = ''; get src() { return this.#src } set src(value) { this.#src = value } }
  demoSources(Frame.prototype, requests, url, 'abc')
  expect(Object.assign(new Frame(), { src: 'https://help.example.com/faq' }).src).toBe(`${url}app/requests/1.html?v=abc`)
  server.close()
})

test('a page without a page’s name is closed in as well, because some servers let the browser guess', async () => {
  const app = join(folder, 'app'), write = (name: string, content: string | Uint8Array) => { mkdirSync(join(app, name, '..'), { recursive: true }); writeFileSync(join(app, name), content) }
  write('assets/help', '\n <!DOCTYPE html><p>1')
  write('assets/row.tmpl', '<p onclick="a()">')
  write('assets/wide', Buffer.from('\uFEFF<script>1</script>', 'utf16le'))
  write('assets/feed', '<?xml version="1.0"?>\n<feed><script xmlns="http://www.w3.org/1999/xhtml">1</script></feed>')
  write('requests/1', '<html>')
  // Nothing of these runs, or every server knows them. A script may begin like a page.
  const others = { 'assets/list.plist': '<?xml version="1.0"?><plist><true/></plist>', 'assets/old.js': '<!-- \nrun()', 'assets/a.css': '<!-- p {} -->', 'assets/a.txt': '<p>', 'assets/README': 'a <b>', 'assets/heart': '<3', 'assets/clip': '\0<p>' }
  for (const [name, content] of Object.entries(others)) write(name, content)
  const names = closePages(app, []), read = (name: string) => readFileSync(join(app, name), 'utf8')
  expect(names).toEqual(['assets/feed', 'assets/help', 'assets/row.tmpl', 'assets/wide', 'requests/1'])
  for (const [name, content] of Object.entries(others)) expect(read(name), name).toBe(content)
  // It has to begin with something a browser goes by, and a byte order mark isn't.
  const policy = `<meta http-equiv="Content-Security-Policy" content="${policyFor([])}"`
  expect(read('assets/help').startsWith(`<!----><!DOCTYPE html><meta charset="utf-8">${policy}><script `)).toBe(true)
  for (const name of names.slice(2)) expect(read(name).startsWith(`<!----><meta charset="utf-8">${policy}><script `), name).toBe(true)
  expect(read('assets/feed').startsWith(`<?xml version="1.0"?>\n<feed><head xmlns="http://www.w3.org/1999/xhtml">${policy}/><script `)).toBe(true)

  const { url, server } = await serve(folder), answer = await demoFetch(fetch, [], url, 'abc', [], names)('app/assets/row.tmpl')
  expect([answer.headers.get('content-type'), await answer.text()]).toEqual(['application/octet-stream', '<p onclick="a()">'])
  server.close()
})

test('a worker from a file runs from a blob, and finds what is next to its file, also another worker', async () => {
  const wrap = new Function(`${pageStart.replace(/\nstartPage\(.*$/, '')}\nreturn wrapWorkers`)() as (window: object, whole: (address: string) => string) => void
  const made: { code: Blob | string, options?: object }[] = [], asked: string[] = []
  class Request { url: string; constructor(input: string | { url: string }) { this.url = typeof input === 'string' ? input : input.url } }
  /** Enough of a page or a worker. */
  const world = () => ({
    URL: Object.assign(class extends URL {}, { createObjectURL: (blob: Blob) => blob }), Blob, Request, Worker: class { constructor(code: Blob | string, options?: object) { made.push({ code, options }) } },
    fetch: (input: string | Request) => asked.push(typeof input === 'string' ? input : input.url), importScripts: (...all: string[]) => asked.push(...all),
    XMLHttpRequest: class { open(_: string, address: string) { asked.push(address) } },
  })
  type World = ReturnType<typeof world> & { location: URL }
  /** Runs what the last one was made with, up to where a module is loaded. */
  const start = async (): Promise<World> => {
    const inside = world() as World, code = (await (made.at(-1)!.code as Blob).text()).split('\nconst held')[0]!
    new Function('self', ...Object.keys(inside), code)(inside, ...Object.values(inside))
    return inside
  }
  const page = world()
  wrap(page, address => new URL(address, `${me}app/assets/`).href)
  for (const type of ['classic', 'module']) {
    new page.Worker('jobs/a.js', { type })
    const first = await start()
    expect(asked.splice(0)).toEqual(type === 'module' ? [] : [`${me}app/assets/jobs/a.js`])
    expect(first.location.href).toBe(`${me}app/assets/jobs/a.js`)
    first.fetch('b.json')
    first.fetch(new first.Request('c.json'))
    new first.XMLHttpRequest().open('GET', '../d.json')
    first.importScripts('e.js', 'https://a.example/f.js')
    expect(asked.splice(0)).toEqual([...['jobs/b.json', 'jobs/c.json', 'd.json', 'jobs/e.js'].map(name => `${me}app/assets/${name}`), 'https://a.example/f.js'])
    new first.Worker('more/g.js')
    const second = await start()
    second.fetch('h.json')
    expect(asked.splice(0)).toEqual([`${me}app/assets/jobs/more/g.js`, `${me}app/assets/jobs/more/h.json`])
  }
  // One that a page wrote itself stays as it is.
  new page.Worker('blob:https://me.example/1')
  expect(made.at(-1)!.code).toBe('blob:https://me.example/1')
})

test('a WebSocket only reaches live servers', async () => {
  const { stop } = listen(), opened: unknown[][] = []
  class Real { constructor(...all: unknown[]) { opened.push(all) } }
  expect(new (demoSocket(Real, [], me))('wss://api.example.com/feed')).not.toBeInstanceOf(Real)
  const Socket = demoSocket(Real, [], me, [host('api.example.com')])
  expect(new Socket('ws://api.example.com/feed', ['json'])).toBeInstanceOf(Real)
  expect(opened).toEqual([['wss://api.example.com/feed', ['json']]])
  const heard: unknown[] = [], lost = new Socket('wss://other.example/')
  Object.assign(lost, { onerror: () => heard.push('error'), onclose: (event: { code: number }) => heard.push(event.code) })
  expect([lost.readyState, heard]).toEqual([3, []])
  await new Promise(resolve => setTimeout(resolve))
  expect([heard, opened.length]).toEqual([['error', 1006], 1])
  stop()
})
