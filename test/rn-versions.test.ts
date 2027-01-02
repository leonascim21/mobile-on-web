import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { toolsFor } from '../src/expo/bare.ts'
// @ts-expect-error Plain JavaScript
import { keepPage } from '../shims/Expo/react-native/inside/links.js'

describe('what builds an app without Expo', () => {
  const expo = (version: string) => toolsFor(version).packages.expo
  it('goes by the React Native of the app, also for versions between two', () => {
    expect(toolsFor('0.73.11').sdk).toBe(50)
    expect(toolsFor('0.74.7').sdk).toBe(51)
    expect(expo('0.75.5')).toBe(expo('0.76.9'))
    expect(expo('^0.78.0')).toBe(expo('0.79.6'))
    expect(expo('0.80.3')).toBe(expo('0.81.5'))
    for (let minor = 74; minor < 89; minor++) expect(toolsFor(`0.${minor}.0`).sdk).toBeGreaterThanOrEqual(toolsFor(`0.${minor - 1}.0`).sdk)
  })
  it('is the newest there is for a version that came later', () => {
    for (const version of ['0.90.0-nightly-20270102-abc', '0.95.0', '1.0.0']) expect(toolsFor(version)).toEqual(toolsFor('0.89.1'))
  })
  it('is always the same', () => {
    for (const version of ['0.73.11', '0.74.7', '0.77.3', '0.82.1', '0.89.1']) for (const tool of Object.values(toolsFor(version).packages)) expect(tool).toMatch(/^\d+\.\d+\.\d+$/)
  })
  it('has the server that Expo 50 and 51 leave to the app', () => {
    expect(toolsFor('0.73.0').packages['@react-native-community/cli-server-api']).toBe('12.3.7')
    expect(toolsFor('0.74.0').packages['@react-native-community/cli-server-api']).toBe('13.6.9')
  })
  it('is missing for an app that is too old', () => expect(() => toolsFor('0.72.17')).toThrow('This app is made with React Native 0.72.17, and demos work with 0.73 and later.'))
})

describe('code of packages that only a phone could run', () => {
  const app = mkdtempSync(join(tmpdir(), 'mobile-on-web-versions-')), inside = join(app, '.mobile-on-web')
  const put = (file: string, text: string) => { mkdirSync(join(app, file, '..'), { recursive: true }); writeFileSync(join(app, file), text) }
  put('.mobile-on-web/transformer.cjs', readFileSync(fileURLToPath(new URL('../shims/Expo/transformer.cjs', import.meta.url)), 'utf8'))
  put('.mobile-on-web/settings.json', JSON.stringify({ app, tree: app, isXcode: true, native: [], asOnPhone: [], addressed: [] }))
  put('.mobile-on-web/upstream.json', 'null')
  for (const name of ['expo', '@expo/metro-config', '@babel/core']) put(`node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }))
  put('node_modules/@babel/core/index.js', '')
  put('node_modules/@expo/metro-config/babel-transformer.js', 'exports.transform = ({ src }) => src')
  const load = createRequire(join(app, 'index.js')), Module = load('node:module'), { _resolveFilename } = Module
  const { transform } = load('./.mobile-on-web/transformer.cjs')
  afterAll(() => { Module._resolveFilename = _resolveFilename; rmSync(app, { recursive: true }) })
  const built = (file: string, src: string) => transform({ filename: join('node_modules', file), src })

  it('has animations from an older Reanimated', () => {
    expect(built('react-native-reanimated-carousel/lib/commonjs/a.js', '_f._closure={size:size};_f.asString="";')).toBe('_f.__closure = _f._closure = {size:size};_f.asString="";')
    expect(built('some/new.js', 'f.__closure = {size};')).toBe('f.__closure = {size};')
  })
  it('shows the messages of an older chat', () => expect(built('react-native-gifted-chat/lib/GiftedChat.js', '<Messages messages={state.messages}/>')).toBe('<Messages messages={messages}/>'))
  it('finds the list in a sheet', () => {
    const code = built('@gorhom/bottom-sheet/src/utilities/getRefNativeTag.ts', "const tag = ref => { let nativeTag; if (!nativeTag || typeof nativeTag !== 'number') throw new Error('none'); return nativeTag }")
    const tag = new Function(`${code}; return tag`)()
    expect(tag({ current: 'the list' })).toBe('the list')
    expect(() => tag({ current: null })).toThrow('none')
  })
  it('hears from an animation who gets a touch', () => {
    const code = built('react-native-reanimated/lib/module/ReanimatedModule/js-reanimated/index.js', 'for (const key in domStyle) {\n  component.style[key] = domStyle[key];\n}')
    const told: string[] = [], component = { style: { pointerEvents: 'none' }, setAttribute: (name: string, value: string) => told.push(`${name}=${value}`) }
    new Function('component', 'domStyle', code)(component, { opacity: 1, pointerEvents: 'box-only' })
    expect([component.style, told]).toEqual([{ opacity: 1, pointerEvents: '' }, ['pointerevents=box-only']])
    expect(built('react-native-reanimated/src/ReanimatedModule/js-reanimated/index.ts', "style[key] = domStyle[key] ?? '';")).toContain("removeAttribute('pointerevents'); style[key] = ")
  })
  it('takes a film in the app for one', () => {
    expect(built('react-native-video/src/Video.tsx', "typeof source === 'number'")).toBe("typeof source !== 'object'")
    expect(built('another/src/Video.tsx', "typeof source === 'number'")).toBe("typeof source === 'number'")
  })
  it('builds drawings with the transformer for a browser, and leaves out what is for a phone', () => {
    expect(load.resolve('@react-native/metro-babel-transformer')).toBe(resolve(load.resolve('@expo/metro-config/babel-transformer')))
    expect(load.resolve('@react-native/babel-plugin-codegen')).toBe(join(inside, 'no-plugin.cjs'))
  })
  it('builds with our preset when a package has the app’s Babel settings', () => {
    for (const from of ['', 'node_modules/settings/', 'node_modules/babel-preset-expo/']) put(`${from}node_modules/@react-native/babel-preset/index.js`, '')
    const from = (folder: string) => createRequire(join(app, folder, 'index.js')).resolve('@react-native/babel-preset'), own = 'node_modules/@react-native/babel-preset/index.js'
    expect(from('node_modules/settings')).toBe(join(app, own))
    expect(from('node_modules/babel-preset-expo')).toBe(join(app, 'node_modules/babel-preset-expo', own))
  })
})

it('finds a file of the app that is called like Expo’s settings', () => {
  const app = realpathSync(mkdtempSync(join(tmpdir(), 'mobile-on-web-called-'))), ours = fileURLToPath(new URL('../shims/Expo/', import.meta.url))
  const put = (file: string, text: string) => { mkdirSync(join(app, file, '..'), { recursive: true }); writeFileSync(join(app, file), text) }
  for (const name of ['metro.cjs', 'native.cjs', 'nativewind.cjs']) cpSync(join(ours, name), join(app, '.mobile-on-web', name))
  cpSync(join(ours, 'react-native'), join(app, '.mobile-on-web/shims/react-native'), { recursive: true })
  put('.mobile-on-web/settings.json', JSON.stringify({ app, tree: app, isXcode: true, standIns: [], parts: [], replaced: [], native: [], modules: [], watched: [], fine: [] }))
  put('node_modules/expo/metro-config.js', 'exports.getDefaultConfig = () => ({ resolver: {}, transformer: {} })')
  for (const file of ['app.config.native.js', 'app.config.native.json', 'src/app.config.js']) put(file, '')
  // It writes what it used when it ends, so that is before the folder is gone.
  const asked = [['index.js', './app.config.js'], ['src/a.js', '../app.config.json'], ['src/a.js', './app.config.js']]
  const found = JSON.parse(execFileSync(process.execPath, ['-e', `require('./.mobile-on-web/metro.cjs')().then(({ resolver }) => console.log(JSON.stringify(${JSON.stringify(asked)}.map(([from, name]) => {
    const resolveRequest = (context, name) => ({ type: 'sourceFile', filePath: require('path').resolve(context.originModulePath, '..', name) })
    return require('path').relative('.', resolver.resolveRequest({ originModulePath: require('path').resolve(from), sourceExts: ['js'], resolveRequest }, name, 'web').filePath)
  }))))`], { cwd: app, encoding: 'utf8' }))
  rmSync(app, { recursive: true })
  expect(found).toEqual(['app.config.native.js', 'app.config.native.json', join('src', 'app.config.js')])
})

describe('a link in a package for the web', () => {
  const press = (href: string, defaultPrevented = false) => {
    const { origin, protocol } = new URL(href), link: Record<string, unknown> = { origin, protocol }, event = { target: { closest: () => link }, defaultPrevented, isKept: false, preventDefault() { event.isKept = true } }
    keepPage(event)
    return { isKept: event.isKept, target: link.target }
  }
  it('never leaves the app', () => {
    Object.assign(globalThis, { location: new URL('https://demo.example/app.html') })
    expect(press('https://demo.example/other')).toEqual({ isKept: true, target: undefined })
    expect(press('mailto:someone@example.com')).toEqual({ isKept: true, target: undefined })
    expect(press('https://example.com/')).toEqual({ isKept: false, target: '_blank' })
    expect(press('https://example.com/', true)).toEqual({ isKept: false, target: undefined })
  })
})
