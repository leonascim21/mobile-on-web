import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
// @ts-expect-error Plain JavaScript
import { shapeOf, sizesOf } from '../shims/Expo/react-native/inside/layout.js'
import { build } from '../src/build.ts'
import { readConfig } from '../src/config.ts'
import { describeExpo, inspectExpo, secretsIn } from '../src/expo/inspect.ts'
import { copyProject } from '../src/expo/install.ts'
import { standIns } from '../src/expo/modules.ts'
import { codeIn, importsIn, packageOf, readProject } from '../src/expo/project.ts'
import { expoNotices, reportExpo } from '../src/expo/report.ts'
import { symbolsIn } from '../src/expo/symbols.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))

const write = (files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true })
    writeFileSync(join(folder, name), text)
  }
}
const manifest = (...packages: string[]) => JSON.stringify({ name: 'app', dependencies: Object.fromEntries(['expo', ...packages].map(name => [name, '~54.0.0'])) })

test('finds the modules that code asks for', () => {
  const code = `import App, { type Props } from './App'
import * as Haptics from "expo-haptics"
import 'side-effect'
import type { Only } from 'types-only'
// import Gone from 'commented'
/* require('also-gone') */
export { one } from '../one'
const late = () => import('@scope/late/part'), image = require('./a.png')
const text = "// not a comment", after = require('after')
import {
  Many,
} from 'many'`
  expect(importsIn(code)).toEqual([['./App', 1], ['expo-haptics', 2], ['side-effect', 3], ['../one', 7], ['@scope/late/part', 8], ['./a.png', 8], ['after', 9], ['many', 12]].map(([module, line]) => ({ module, line })))
  expect(['expo-router/entry', '@scope/late/part', './App', '@/theme', '~/theme', '#theme'].map(packageOf)).toEqual(['expo-router', '@scope/late', undefined, undefined, undefined, undefined])
})

test('knows what installs an app, also in a workspace', () => {
  write({ 'package.json': '{ "workspaces": ["apps/*"], "packageManager": "yarn@4.9.2+sha512.abc" }', 'yarn.lock': '__metadata:\n  version: 8\n', 'apps/one/package.json': manifest(), 'apps/two/.git/HEAD': '', 'apps/two/inner/package.json': manifest() })
  expect(readProject(join(folder, 'apps/one'))).toMatchObject({ whole: folder, isInstalled: false, installer: { command: 'npx', args: ['--yes', '@yarnpkg/cli-dist@4.9.2', 'install', '--immutable', '--mode=skip-build'] } })
  // In a repository of its own, so it isn't one of them.
  expect(readProject(join(folder, 'apps/two/inner'))).toMatchObject({ whole: join(folder, 'apps/two/inner') })
  write({ 'apps/alone/.git/HEAD': '', 'apps/alone/package.json': manifest(), 'apps/listed/package.json': manifest(), 'apps/listed/package-lock.json': '{}' })
  for (const name of ['alone', 'listed']) expect(readProject(join(folder, 'apps', name))).toMatchObject({ whole: join(folder, 'apps', name) })
  symlinkSync('apps/one', join(folder, 'shortcut'))
  expect(readProject(join(folder, 'shortcut')).root).toBe(join(realpathSync(folder), 'apps/one'))
  write({ 'yarn.lock': '# yarn lockfile v1\n', 'node_modules/expo/package.json': '{}' })
  expect(readProject(join(folder, 'apps/one'))).toMatchObject({ isInstalled: true, installer: { command: 'yarn' } })
})

test('says what an app uses, where, and what can’t be in a demo', () => {
  const native = { 'node_modules/expo/package.json': '{ "version": "54.0.38" }', 'node_modules/only-native/package.json': '{ "name": "only-native" }', 'node_modules/only-native/only-native.podspec': '', 'node_modules/only-native/src/index.js': "NativeModules.X", 'node_modules/fine/package.json': '{ "name": "fine" }' }
  write({
    ...native, 'package.json': manifest('only-native', 'fine', 'expo-screen-orientation'),
    '.env': 'EXPO_PUBLIC_API_KEY=first\nEXPO_PUBLIC_CITY=Recife\n', '.env.local': '# mine\nEXPO_PUBLIC_API_KEY="second"\n',
    'App.tsx': "import X from 'only-native'\nimport 'fine'\nimport 'alias/theme'\nimport * as Turn from 'expo-screen-orientation'\nfetch(process.env.EXPO_PUBLIC_API_KEY + process.env.EXPO_PUBLIC_CITY)\n",
    'src/keys.js': "const apiKey = 'abcdefghijklmnop'\n// const password = 'abcdefghijklmnop'\n",
    'app/pay+api.ts': "const secret = 'on the server only'\nimport 'on-server'\n", 'App.test.tsx': "import 'tests'", 'ios/Pods/x.js': "import 'pods'",
  })
  const report = inspectExpo(readProject(folder))
  expect(report).toMatchObject({
    version: '54.0.38', packages: ['expo-screen-orientation', 'fine', 'only-native'], codeFiles: ['App.tsx', 'app/pay+api.ts', 'src/keys.js'], serverFiles: ['app/pay+api.ts'],
    missing: [{ module: 'only-native', places: [{ file: 'App.tsx', line: 1 }] }],
    secrets: [{ file: '.env.local', line: 2, what: 'EXPO_PUBLIC_API_KEY, which the code uses' }, { file: 'src/keys.js', line: 1, what: 'possible secret' }],
  })
  // A newer one has a version for browsers itself.
  for (const [version, before] of [['15.16.0', undefined], ['15.2.0', '15.6']]) {
    write({ 'App.tsx': "import 'react-native-svg'\nimport 'react-native'", 'package.json': manifest('react-native-svg', 'react-native'), 'node_modules/react-native-svg/package.json': `{ "version": "${version}" }` })
    const newer = inspectExpo(readProject(folder))
    expect(newer.standIns.map(one => one.before)).toEqual(before ? [before] : [])
    expect(describeExpo(newer)).toContain(before ? 'As they are: none\nIn a version made for the browser: react-native, react-native-svg\n' : 'As they are: react-native-svg\nIn a version made for the browser: react-native\n')
  }
  const text = describeExpo(report)
  expect(text).toContain('As they are: fine\n')
  expect(text).toContain('  only-native\n    App.tsx:1')
  expect(text).toContain('    app/pay+api.ts')
})

test('tells native code from code that also runs in a browser', () => {
  const { isNativeOnly } = createRequire(import.meta.url)('../shims/Expo/native.cjs') as { isNativeOnly: (folder: string, fine: string[]) => boolean }
  const only = (name: string, files: Record<string, string>, fine: string[] = []) => {
    write(Object.fromEntries(Object.entries({ 'package.json': `{ "name": "${name}" }`, ...files }).map(([file, text]) => [`${name}/${file}`, text])))
    return isNativeOnly(join(folder, name), fine)
  }
  expect(only('plain', { 'index.js': '' })).toBe(false)
  expect(only('pod', { 'pod.podspec': '', 'src/index.js': '' })).toBe(true)
  expect(only('known', { 'known.podspec': '', 'src/index.js': '' }, ['known'])).toBe(false)
  expect(only('web', { 'web.podspec': '', 'src/index.web.js': '' })).toBe(false)
  expect(only('asks', { 'asks.podspec': '', 'src/index.js': "Platform.OS === 'web'" })).toBe(false)
  expect(only('sibling', { 'sibling.podspec': '', 'src/view.ios.js': '', 'src/view.js': '' })).toBe(false)
  expect(only('example', { 'example.podspec': '', 'src/index.js': '', 'example/App.web.js': '' })).toBe(true)
  expect(only('module', { 'expo-module.config.json': '{ "platforms": ["apple", "android"] }', 'src/index.js': '' })).toBe(true)
  expect(only('for-web', { 'expo-module.config.json': '{ "platforms": ["web"] }', 'src/index.js': '' })).toBe(false)
})

test('copies a project without what isn’t its own, and links its packages', () => {
  write({ 'app/package.json': manifest('one'), 'app/App.js': 'app', 'app/ios/Podfile': '', 'app/src/ios/kept.js': 'kept', 'app/dist/index.html': '', 'app/src/dist/kept.js': 'kept', 'app/node_modules/expo/package.json': '{ "dependencies": { "expo-asset": "1" } }', 'app/node_modules/expo/node_modules/expo-asset/package.json': '{}', 'app/node_modules/@a/b/index.js': 'b', 'app/node_modules/nativewind/index.js': 'wind', 'web/react-dom/index.js': 'dom' })
  const project = readProject(join(folder, 'app')), app = copyProject(project, project.whole, join(folder, 'web'), join(folder, 'tree'))
  const has = (path: string) => { try { return readFileSync(join(app, path), 'utf8') } catch { return undefined } }
  expect(['App.js', 'ios/Podfile', 'src/ios/kept.js', 'dist/index.html', 'src/dist/kept.js', 'node_modules/@a/b/index.js', 'node_modules/react-dom/index.js', 'node_modules/expo-asset/package.json'].map(has)).toEqual(['app', undefined, 'kept', undefined, 'kept', 'b', 'dom', '{}'])
  // One that writes next to itself must not write in the project.
  writeFileSync(join(app, 'node_modules/nativewind/index.js'), 'changed')
  expect(readFileSync(join(folder, 'app/node_modules/nativewind/index.js'), 'utf8')).toBe('wind')
})

test('copies a package once, with what pnpm has next to it', () => {
  write({
    'app/package.json': manifest(), 'app/node_modules/.pnpm/wind@1/node_modules/nativewind/index.js': 'wind', 'app/node_modules/.pnpm/interop@1/node_modules/react-native-css-interop/index.js': 'interop',
    'app/node_modules/.pnpm/helper@1/node_modules/helper/index.js': 'helper',
  })
  const store = join(folder, 'app/node_modules/.pnpm')
  symlinkSync('.pnpm/wind@1/node_modules/nativewind', join(folder, 'app/node_modules/nativewind'))
  symlinkSync('.pnpm/interop@1/node_modules/react-native-css-interop', join(folder, 'app/node_modules/react-native-css-interop'))
  symlinkSync('../../interop@1/node_modules/react-native-css-interop', join(store, 'wind@1/node_modules/react-native-css-interop'))
  symlinkSync('../../helper@1/node_modules/helper', join(store, 'interop@1/node_modules/helper'))
  const project = readProject(join(folder, 'app')), app = copyProject(project, project.whole, undefined, join(folder, 'tree'))
  const find = (from: string, name: string) => createRequire(realpathSync(join(from, 'index.js'))).resolve(name)
  const interop = find(join(app, 'node_modules/nativewind'), 'react-native-css-interop')
  expect(interop.startsWith(realpathSync(app))).toBe(true)
  expect(realpathSync(join(app, 'node_modules/react-native-css-interop/index.js'))).toBe(interop)
  expect(find(dirname(interop), 'helper')).toBe(realpathSync(join(store, 'helper@1/node_modules/helper/index.js')))
})

test('copies no older demo, and follows no link that has no end or leads out', () => {
  write({ 'app/package.json': manifest(), 'app/web/site/app.html': '', 'app/web/REPORT.md': '# App on the web\n', 'app/src/one.js': 'one', 'else/secret.js': '' })
  for (const [to, name] of [['.', 'self'], ['../else', 'out'], ['src', 'again'], ['nowhere', 'dead']] as const) symlinkSync(to, join(folder, 'app', name))
  execFileSync('mkfifo', [join(folder, 'app/pipe')])
  const project = readProject(join(folder, 'app')), app = copyProject(project, project.whole, undefined, join(folder, 'tree'))
  expect(readdirSync(app).sort()).toEqual(['again', 'node_modules', 'package.json', 'src'])
  expect(codeIn(project)).toEqual(['src/one.js'])
})

test('names files of packages without the folders around the project', () => {
  const plugin = createRequire(import.meta.url)('../shims/Expo/assets.cjs') as (asset: object) => { name: string, httpServerLocation: string }
  const placed = (httpServerLocation: string, name = 'a') => { const made = plugin({ name, scales: [1], files: [''], httpServerLocation }); return `${made.httpServerLocation}/${made.name}` }
  expect(placed('/assets/src/img')).toBe('/assets/src/img/a')
  expect(placed('/assets/../../../me/client/node_modules/icons/img')).toBe('/assets/packages/icons/img/a')
  expect(placed('/assets?export_path=/b/assets/node_modules/.pnpm/x@1/node_modules/@a/x')).toBe('/assets?export_path=/b/assets/packages/@a/x/a')
  expect(placed('/assets/../../shared/img')).toBe('/assets/packages/img/a')
  expect(placed('/assets/100% #1', 'why?')).toBe('/assets/100_ _1/why_')
})

test('finds keys among the settings that an app can read', () => {
  const text = 'export default {\n  extra: {\n    city: "Recife",\n    stripe: { secretKey: process.env.KEY },\n    maps: "x" } }'
  expect(secretsIn({ city: 'A long name of a city', stripe: { secretKey: 'abcdefghijklmnop' }, maps: `AIza${'a'.repeat(35)}`, tokens: 12, none: null }, 'app.config.js', text).map(({ line, what }) => [line, what]))
    .toEqual([[4, 'secretKey in "extra", which the app can read'], [5, 'maps in "extra", which the app can read']])
})

test('explains Expo projects it can’t build', async () => {
  write({ 'package.json': manifest() })
  process.env.MOBILE_ON_WEB_TEST_BUILDS = join(folder, 'builds')
  const out = join(folder, 'out')
  await expect(build(folder, { out: join(tmpdir(), 'mobile-on-web-never'), target: 'App' })).rejects.toThrow('An Expo project only has one app')
  await expect(build(folder, { out: join(tmpdir(), 'mobile-on-web-never') })).rejects.toThrow('no list of the versions it uses')
  write({ 'mobile-on-web.json': '{ "arguments": ["-x"] }' })
  await expect(build(folder, { out })).rejects.toThrow('use "path" in mobile-on-web.json')
  write({ 'mobile-on-web.json': '{}', 'package.json': '{ "dependencies": { "expo": "^49.0.0" } }' })
  await expect(build(folder, { out })).rejects.toThrow('made with Expo SDK 49, and demos work with SDK 50 and later')
})

test('reports what a build did', () => {
  write({ 'package.json': manifest(), 'App.js': '', 'node_modules/one/package.json': '{ "name": "one", "version": "1.2.3", "license": "MIT" }', 'node_modules/one/LICENSE': 'The licence of one' })
  const report = { ...inspectExpo(readProject(folder)), serverFiles: ['app/pay+api.ts'], packages: ['expo-real'] }
  const text = reportExpo({
    name: 'App', report, config: readConfig(folder), added: { 'react-native-web': '0.21.0', 'react-dom': '19.1.0' }, bytes: 2_000_000, compressed: 400_000, fast: false, check: { state: 'ready', errors: [], warnings: [] },
    used: [{ names: ['expo-real'], file: 'a.js', works: true }, { names: ['expo-inside'], file: 'c.js', works: true }, { names: ['expo-face'], file: 'b.js', note: 'Face ID always recognises the visitor.' }, { names: ['one-count', 'other-count'], file: 'd.js', note: 'Nothing is counted.' }],
  })
  expect(text).toContain('Built from 1 code file with Expo ~54.0.0, and for the browser react-native-web 0.21.0 and react-dom 19.1.0.')
  expect(text).toContain('- expo-face is simulated. Face ID always recognises the visitor.')
  expect(text).toContain('- one-count, other-count are simulated. Nothing is counted.')
  expect(text).toContain('details can differ: expo-real.')
  expect(text).toContain('- `app/pay+api.ts` runs on a server')
  const notices = expoNotices([join(folder, 'node_modules/one')], ['symbols/data.js', 'kit/map/pins.js'], false)
  expect([/Lucide Icons/, /- World Atlas/, /- SQLite/, /- Open Runde/].map(one => one.test(notices))).toEqual([true, false, false, false])
  expect(expoNotices([], ['react-native/View.js', 'kit/map/land.json', 'native/sqlite/wasm.js'], true)).toMatch(/- Open Runde[^]*- react-native-web[^]*- World Atlas[^]*- SQLite[^]*Copyright \(c\) Nicolas Gallagher[^]*Copyright 2013-2019 Michael Bostock/)
  expect(notices).toContain('- one 1.2.3 (MIT)')
  expect(notices).toContain('The licence of one')
})

test('every stand-in is there, once, and says what it only pretends', () => {
  // The same package can have another one for its older versions.
  const names = standIns.flatMap(one => one.names.map(name => `${name} ${one.before ?? ''}`))
  expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([])
  for (const one of standIns) {
    expect(one.file || one.native, one.names[0]).toBeTruthy()
    for (const file of [one.file, ...Object.values(one.parts ?? {})]) if (file) expect(readFileSync(new URL(`../shims/Expo/modules/${file}`, import.meta.url), 'utf8').length, file).toBeGreaterThan(0)
    if (!one.works) expect(one.note, one.names[0]).toMatch(/^[A-Z].*\.$/)
  }
})

test('finds the symbols that code can ask for', () => {
  const names = ['a.star', 'bell', 'bell.fill', 'chevron.left', 'chevron.left.circle', 'chevron.up', 'heart', 'heart.slash', 'moon'], table = { icons: {}, symbols: Object.fromEntries(names.map(name => [name, 'x|0'])) }
  const found = (...texts: string[]) => symbolsIn(texts, table).filter(name => !['chevron.left', 'chevron.up'].includes(name))
  expect(found("<Icon name='bell' /> // moon")).toEqual(['bell', 'bell.fill'])
  expect(found('`${name}.slash`', '"heart"')).toEqual(['heart', 'heart.slash'])
  expect(found("'chevron.' + side")).toEqual(['chevron.left.circle'])
  expect(found('`chevron.${isUp ? "up" : "left"}.circle`')).toEqual(['chevron.left.circle'])
  expect(found("'heart.text.square' 'no.such.name'")).toEqual(['heart'])
  expect(found('"See the moon."')).toEqual([])
})

test('takes a picture’s own size only for what its style doesn’t name', () => {
  const own = { width: 1200, height: 800 }
  expect(sizesOf({}, own)).toEqual(own)
  expect(sizesOf({ width: 60 }, own)).toEqual({ height: 800 })
  // How apps let a picture be as wide as its parent, and as tall as its shape says.
  expect(sizesOf({ width: '100%', height: undefined, aspectRatio: 1.5 }, own)).toEqual({})
  expect(sizesOf({ flex: 1, width: undefined, height: undefined }, own)).toEqual({})
  // Without a width, a picture is as wide as its parent, and it keeps the height of its file.
  expect(sizesOf({ width: undefined }, own)).toEqual({ height: 800 })
  // The arrows of react-native-calendars have no more than this in a browser.
  expect(sizesOf({ width: undefined, height: undefined }, own)).toEqual(own)
  expect([shapeOf(1.5), shapeOf('3 / 2'), shapeOf(undefined)]).toEqual([1.5, 1.5, Number.NaN])
})
