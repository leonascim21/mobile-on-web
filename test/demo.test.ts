import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { answerFor, argumentValues, demoFetch, demoSources, demoStorage, demoPlayback, install, languageFor } from '../shell/demo.js'
import { readConfig } from '../src/config.ts'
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
    vi.stubGlobal('location', { search, pathname: '/app.html' })
    vi.stubGlobal('document', { baseURI: 'https://example.com/' })
    vi.stubGlobal('window', { __swiftuiwebAssets: { localizations: languages }, localStorage: fakeStorage(), fetch, addEventListener: () => {} })
    for (const name of ['HTMLImageElement', 'HTMLMediaElement', 'HTMLIFrameElement']) vi.stubGlobal(name, class { get src() { return '' } set src(_) {} })
    vi.stubGlobal('Audio', class {})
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
  ['https://*', 'https://api.example.com/a'], ['https://api.example.com*', 'https://api.example.com/a'], ['*/a', 'https://api.example.com/a'],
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

test('sounds, videos and web pages don’t reach the site the demo is on either', () => {
  // As in a browser, an address given to the constructor goes around the element's own `src`.
  const makeElement = () => class { #src; constructor(src = '') { this.#src = src } get src() { return this.#src } set src(value) { this.#src = value } play() {} pause() {} }
  const HTMLImageElement = makeElement(), HTMLIFrameElement = makeElement(), HTMLMediaElement = makeElement(), Audio = HTMLMediaElement
  const window: Record<string, any> = Object.assign(new EventTarget(), { fetch, Audio, localStorage: null })
  const browser = { window, HTMLImageElement, HTMLMediaElement, HTMLIFrameElement, Audio, location: { search: '', pathname: '/demo/app.html' }, document: { baseURI: 'https://me.example/demo/app.html' } }
  for (const [name, value] of Object.entries(browser)) vi.stubGlobal(name, value)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  install({ launch: [], requests: [], version: 'abc' })
  for (const make of [(src: string) => Object.assign(new HTMLIFrameElement(), { src }), (src: string) => Object.assign(new HTMLMediaElement(), { src }), (src: string) => new window.Audio(src)]) {
    expect(make('https://me.example/terms').src).toBe('data:,')
    expect(make('app/assets/a').src).toBe('https://me.example/demo/app/assets/a?v=abc')
  }
  expect(new window.Audio().src).toBe('')
  expect(warn).toHaveBeenCalledTimes(3)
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
  expect(readConfig(folder)).toEqual({ arguments: [], overrides: new Map(), requests: [] })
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
