import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { checkCode, leftOut, versionOf } from '../src/build.ts'
import { checkOut, pageOf } from '../src/demo.ts'
import type { Config } from '../src/config.ts'
import { inspect } from '../src/inspect.ts'
import { notices, reportFor } from '../src/report.ts'

const fixture = new URL('../fixtures/TodoSwiftUI', import.meta.url).pathname
let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))

const write = (path: string, text = '') => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
  return join(folder, path)
}
const demo = (name: string) => {
  for (const file of ['embed.html', 'site/app.html', 'site/index.html', 'site/NOTICES.txt', 'site/app/App.wasm']) write(`${name}/${file}`)
  write(`${name}/REPORT.md`, '# App on the web\n')
  return join(folder, name)
}

test('only replaces a folder with a demo and nothing else', () => {
  const project = dirname(write('work/App/App.swift')), check = (out: string) => () => checkOut(out, project)
  const old = demo('App-web')
  for (const fine of [old, join(folder, 'new/one'), join(project, 'demo')]) expect(check(fine), fine).not.toThrow()
  mkdirSync(join(folder, 'empty'))
  expect(check(join(folder, 'empty'))).not.toThrow()

  symlinkSync(join(folder, 'work'), join(folder, 'link'))
  // The project can look like a demo itself.
  cpSync(old, project, { recursive: true })
  for (const out of [project, join(folder, 'work'), join(folder, 'link'), '/']) expect(check(out), out).toThrow('has the project in it')
  write('docs/REPORT.md', '# App on the web\n')
  write('mine/REPORT.md', '# My report\n')
  write('mine/site/app.html')
  for (const out of ['docs', 'mine']) expect(check(join(folder, out)), out).toThrow('isn’t a demo')
  write('App-web/site/CNAME')
  expect(check(old)).toThrow('also has site/CNAME')
  write('App-web/notes.txt')
  expect(check(old)).toThrow('also has notes.txt')
  expect(check(write('file'))).toThrow('is not a folder')
})

test('finds the demo to preview, not a site of the project’s own', () => {
  write('App/site/index.html')
  expect(() => pageOf(join(folder, 'App'))).toThrow('no demo here yet')
  const made = demo('App-web')
  expect([pageOf(join(folder, 'App')), pageOf(made)]).toEqual([join(made, 'site'), join(made, 'site')])
})

test('says which pictures and fonts are missing', () => {
  expect(leftOut([
    'assets: map: map.pdf needs sips to rasterise (not found)', 'assets: map: no usable image', 'assets: Assets.xcassets/bolt.symbolset: symbolset is not supported',
    'assets: logo: defined twice; the later one wins', 'assets: 3 image set(s), 1 colour set(s), 0 data set(s) from 1 catalog(s), 0 font(s)',
  ].join('\n'))).toEqual([
    '`map` is missing: it is a PDF, which only a Mac can convert. An SVG or PNG works everywhere.', '`Assets.xcassets/bolt.symbolset` is missing: symbolset is not supported.',
  ])
})

test('names what can’t be compiled, and builds without it when told to', () => {
  cpSync(fixture, folder, { recursive: true })
  for (const file of ['Shaders.metal', 'Old.xcmappingmodel/xcmapping.xml', 'Model.xcdatamodeld/contents', 'Base.lproj/Main.storyboard', 'Base.lproj/LaunchScreen.storyboard', 'Row.xib']) write(`Todo/${file}`)
  write('Todo/Good.xib', '<document targetRuntime="iOS.CocoaTouch"><objects/></document>')
  const report = inspect(folder), config = { arguments: [], overrides: new Map<string, string | null>(), requests: [], live: [] }
  expect(report.notCompiled).toEqual(['Todo/Base.lproj/Main.storyboard', 'Todo/Old.xcmappingmodel', 'Todo/Row.xib'])
  expect(() => checkCode(report, config)).toThrow('Todo/Shaders.metal')
  expect(() => checkCode(report, { ...config, overrides: new Map([['Todo/Shaders.metal', 'other.swift']]) })).toThrow('Todo/Shaders.metal')
  expect(() => checkCode(report, { ...config, overrides: new Map([['./Todo/Shaders.metal', null]]) })).not.toThrow()

  const text = reportFor({ name: 'Todo', report, config, simulated: ['CoreBluetooth', 'MessageUI'], rewritten: ['Toast'], lost: ['`map` is missing: why.'], bytes: 1, wasm: new Uint8Array(1), fast: false })
  expect(text).toMatch(/^# Todo on the web\n/)
  expect(text).toContain('- What is in `Todo/Old.xcmappingmodel` is missing')
  // The build says why.
  expect(text).not.toContain('Row.xib')
  expect(text).toContain('- `map` is missing: why.')
  expect(text).toContain('- CoreBluetooth is simulated.\n- MessageUI is simulated.\n- Toast works, but is a version made for the browser, so details can differ.\n')
  expect(text).toContain('Not checked, because Chrome wasn’t found.')
})

test('says what a demo with live servers does there', () => {
  const report = { ...inspect(fixture), secrets: [{ file: 'A.swift', line: 3, what: 'API key' }] }
  const write = (live: Config['live'], warnings: string[] = []) => reportFor({
    name: 'Todo', report, config: { arguments: [], overrides: new Map(), requests: [], live }, simulated: [], lost: [], bytes: 1, wasm: new Uint8Array(1), fast: false, check: { state: 'ready', errors: [], warnings },
  })
  const closed = write([], ['POST https://b.example/', 'GET https://a.example/1?key=secret', 'GET https://a.example/1?key=other'].map(one => `[demo] No saved answer for ${one}`).concat('something else'))
  expect(closed).toContain('- All network requests fail')
  expect(closed).toContain('Its first screen asked for these and got no answer:\n\n- `GET https://a.example/1`\n- `POST https://b.example/`\n\n')
  expect(closed).toContain('## Check before you publish')
  expect(closed).not.toMatch(/real server|at your cost/)

  const live = write([{ host: 'api.example.com', cookies: false }, { host: 'localhost:3000', cookies: false }], [...Array.from({ length: 12 }, (_, i) => `https://a.example/${i}`), 'https://api.example.com/b', 'http://localhost:3000/c'].map(one => `[demo] No saved answer for GET ${one}`))
  expect(live).toContain('- Requests to `api.example.com` go to the real server.\n- Requests to `localhost:3000` go to the real server, only in a preview on this computer.\n- All other network requests fail')
  expect(live).toContain('## It uses real servers')
  expect(live).toContain('## Take these out before you publish')
  expect(live).toContain('at your cost')
  expect(live.match(/a\.example/g)).toHaveLength(10)
  expect(live).toContain('- and 2 more\n')
  // The check has no live servers, which says nothing about them.
  expect(live).not.toMatch(/api\.example\.com\/b|localhost:3000\/c/)
})

test('ships the whole licence of everything in a demo', () => {
  for (const file of ['web/NOTICE', 'web/LICENSE', 'checkouts/JavaScriptKit/LICENSE', 'checkouts/swift-syntax/LICENSE.txt', 'wasi/LICENSE-MIT']) write(file, `text of ${file}\n`)
  const all = () => notices(join(folder, 'web'), join(folder, 'checkouts'), join(folder, 'wasi'))
  for (const part of ['text of web/NOTICE', 'text of checkouts/swift-syntax/LICENSE.txt', 'text of wasi/LICENSE-MIT', readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'), 'Lucide Icons and Contributors', 'Cole Bemis', 'Rich Felker', 'Nuxi', 'Copyright 2020 The Inter Project Authors', 'Copyright (c) 2016 The Inter Project Authors']) expect(all()).toContain(part)
  rmSync(join(folder, 'web/NOTICE'))
  expect(all).toThrow('Missing licence')
})

test('a build has another version as soon as any of its files is different', () => {
  write('assets/a.png', '1')
  const first = versionOf(folder)
  expect(versionOf(folder)).toBe(first)
  write('assets/a.png', '2')
  expect(versionOf(folder)).not.toBe(first)
  const page = readFileSync(new URL('../shell/app.html', import.meta.url), 'utf8')
  for (const [, address] of page.matchAll(/['"](?:\.\/)?(app\/[^'"]*\.[^'"]*)['"]/g)) expect(address).toContain('?v={{version}}')
})
