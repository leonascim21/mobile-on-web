import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { argumentValues, demoFetch, demoStorage } from '../shell/demo.js'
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

test('answers requests from saved files and lets nothing else out', async () => {
  writeFileSync(join(folder, 'items.json'), '[1]')
  const { url, server } = await serve(folder)
  const real = vi.fn(fetch), warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const go = demoFetch(real, [
    { url: 'https://api.example.com/items/*', method: 'GET', status: 201, file: 'items.json' },
    { url: 'https://api.example.com/items/*', method: 'DELETE', status: 204, file: 'items.json' },
  ], new URL(url).origin, url)
  const answer = await go('https://api.example.com/items/7?page=2')
  expect([answer.status, answer.url, await answer.json()]).toEqual([201, 'https://api.example.com/items/7?page=2', [1]])
  expect((await go('https://api.example.com/items/7', { method: 'DELETE' })).status).toBe(204)
  expect((await go(`${url}items.json`)).status).toBe(200)
  for (const [outside, options] of [['https://api.example.com/items/7', { method: 'POST' }], ['https://apiXexample.com/items/7', {}]] as const) {
    await expect(go(outside, options)).rejects.toThrow('no internet connection')
  }
  expect(warn).toHaveBeenCalledTimes(2)
  expect(real.mock.calls.every(([where]) => !String(where).startsWith('https:'))).toBe(true)
  warn.mockRestore()
  server.close()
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
  expect(reading({ argument: [] })).toThrow('no setting called "argument"')
  expect(reading({ arguments: '-a b' })).toThrow('should be a list')
  expect(reading({ overrides: { 'A.swift': 'gone.swift' } })).toThrow('doesn’t exist')
  expect(reading('{')).toThrow('mobile-on-web.json')
  expect(() => readConfig(folder, join(folder, 'other.json'))).toThrow('There is no file')
})

test('the frame to embed is wide enough for the phone around the app', () => {
  const page = (name: string) => readFileSync(join(import.meta.dirname, '../shell', name), 'utf8')
  const needed = Number(page('index.html').match(/innerWidth >= (\d+)/)![1])
  const offered = [...page('embed.html').matchAll(/width="(\d+)"/g)].map(m => Number(m[1]))
  expect(offered).toHaveLength(2)
  for (const width of offered) expect(width).toBeGreaterThanOrEqual(needed)
})
