import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, expect, test } from 'vitest'
import { readBare, swap, swapped, toolsFor } from '../src/expo/bare.ts'
import { unknownNames } from '../src/expo/build.ts'
import { describeExpo, inspectExpo } from '../src/expo/inspect.ts'
import { ownModules } from '../src/expo/native.ts'
import { readProject } from '../src/expo/project.ts'
import { kindOf } from '../src/inspect.ts'
import { plistIn } from '../src/xcode/info.ts'

const fixture = new URL('../fixtures/Trails', import.meta.url).pathname, folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
afterAll(() => rmSync(folder, { recursive: true }))

test('knows a React Native app without Expo, also by its ios folder', () => {
  expect(kindOf(fixture)).toBe('react-native')
  expect(() => kindOf(join(fixture, 'ios'))).toThrow(`Give the folder around it: ${fixture}`)
  const around = join(folder, 'around')
  cpSync(fixture, join(around, 'mobile'), { recursive: true })
  expect(() => kindOf(around)).toThrow(`Give that one: ${join(around, 'mobile')}`)
})

test('takes the tools made for the same React Native', () => {
  expect(['0.73.2', '^0.74.0', '0.77.3', '0.79.7', '0.81.6', '0.84.1', '0.89.1', '0.95.0', '1.0.0'].map(one => toolsFor(one).sdk)).toEqual([50, 51, 52, 53, 54, 55, 58, 58, 58])
  expect(() => toolsFor('0.72.17')).toThrow('made with React Native 0.72.17, and demos work with 0.73 and later')
})

test('says that an app is too old before it is built', () => {
  const app = join(folder, 'old')
  mkdirSync(app)
  writeFileSync(join(app, 'index.js'), '')
  writeFileSync(join(app, 'package.json'), '{ "name": "old", "dependencies": { "react-native": "0.72.17" } }')
  expect(describeExpo(inspectExpo(readProject(app)))).toContain('Good to know:\n  This app is made with React Native 0.72.17, and demos work with 0.73 and later.')
})

test('reads the app’s settings from its Xcode project', () => {
  expect(readBare(readProject(fixture))).toMatchObject({
    entry: 'index.js', module: 'TrailsApp',
    exp: { name: 'City Trails', version: '3.1', orientation: 'portrait', userInterfaceStyle: 'light', scheme: ['trails'], ios: { bundleIdentifier: 'com.example.trails' } },
  })
  expect(() => readBare(readProject(fixture), 'Nope')).toThrow('There is no app target or scheme called "Nope". There is: Trails')
})

test('does without an Xcode project', () => {
  const app = join(folder, 'plain')
  mkdirSync(app)
  writeFileSync(join(app, 'package.json'), '{ "name": "plain", "dependencies": { "react-native": "0.81.6" } }')
  writeFileSync(join(app, 'app.json'), '{ "name": "Plain", "displayName": "Plain Sight" }')
  expect(() => readBare(readProject(app))).toThrow('There is no index.js')
  writeFileSync(join(app, 'index.ios.js'), '')
  expect(readBare(readProject(app))).toMatchObject({ entry: 'index.ios.js', exp: { name: 'Plain Sight', orientation: 'default', userInterfaceStyle: 'automatic' } })
  writeFileSync(join(app, 'app.json'), '{ "name": "Plain", }')
  expect(() => readBare(readProject(app))).toThrow(`${join(app, 'app.json')} can’t be read: `)
})

test('names the app’s own native code', () => {
  const app = join(folder, 'native')
  cpSync(fixture, app, { recursive: true })
  writeFileSync(join(app, 'ios/Trails/More.m'), '// RCT_EXPORT_MODULE(Not)\n@implementation RCTBeep\nRCT_EXPORT_MODULE(Horn)\n@end\n@interface RCT_EXTERN_MODULE(Compass, NSObject)\n@end\n@interface RCT_EXTERN_MODULE(DialManager, RCTViewManager)\n@end\n')
  writeFileSync(join(app, 'src/spec.ts'), "export default TurboModuleRegistry.getEnforcing<Spec>('Altitude')\n")
  const project = readProject(app)
  expect(ownModules(project).map(one => `${one.name} ${one.file}:${one.line}`)).toEqual(['Altitude src/spec.ts:1', 'Compass ios/Trails/More.m:5', 'Dial ios/Trails/More.m:7', 'Horn ios/Trails/More.m:3', 'StepCounter ios/Trails/StepCounter.m:8'])
  const replaced = (name: string) => unknownNames(ownModules(project), ['NativeModules.FromPackage.start()', 'NativeModules.StepCounter.start()'], { overrides: new Map([[name, 'demo/steps.js'], ['src/App.tsx', null]]) })
  expect(['NativeModules.StepCounter', 'NativeViews.Dial', 'NativeModules.FromPackage'].flatMap(replaced)).toEqual([])
  expect(replaced('NativeModules.StepCount')[0]).toContain('There is an override of NativeModules.StepCount, but that isn’t in the app’s own code. It has: NativeModules.Altitude,')
  const text = describeExpo(inspectExpo(project))
  expect(text).toContain('React Native 0.89.1 app, 4 code files')
  expect(text).toContain('  NativeModules.StepCounter\n    ios/Trails/StepCounter.m:8')
})

test('joins Metro settings as Metro does', async () => {
  const modules = join(folder, 'metro/node_modules')
  mkdirSync(join(modules, 'expo'), { recursive: true })
  writeFileSync(join(modules, 'expo/package.json'), '{}')
  writeFileSync(join(modules, 'expo/metro-config.js'), 'exports.getDefaultConfig = root => ({ root, resolver: { assetExts: ["png", "svg"], sourceExts: ["js"] } })')
  swap(modules, '@react-native/metro-config')
  expect(existsSync(join(modules, '@react-native/metro-config/index.js'))).toBe(true)
  const { getDefaultConfig, mergeConfig } = createRequire(join(modules, 'index.js'))('@react-native/metro-config')
  expect(mergeConfig(getDefaultConfig('here'), { resolver: { sourceExts: ['js', 'svg'] } }, (all: object) => ({ ...all, maxWorkers: 2 }))).toEqual({ root: 'here', maxWorkers: 2, resolver: { assetExts: ['png', 'svg'], sourceExts: ['js', 'svg'] } })
  expect(await mergeConfig(getDefaultConfig('here'), Promise.resolve({ root: 'there' }))).toMatchObject({ root: 'there', resolver: { sourceExts: ['js'] } })
})

test('gives its tools to settings at the top of a workspace, and to those written as modules', async () => {
  const top = join(folder, 'work'), app = join(top, 'apps/mobile'), here = process.cwd()
  const put = (file: string, text: string) => { mkdirSync(join(app, file, '..'), { recursive: true }); writeFileSync(join(app, file), text) }
  put('node_modules/expo/package.json', '{}')
  put('node_modules/expo/metro-config.js', 'exports.getDefaultConfig = root => ({ root })')
  put('node_modules/babel-preset-expo/index.js', 'module.exports = (api, options) => ({ api, options })')
  // That of another app.
  for (const [name, text] of [['expo/package.json', '{}'], ['expo/metro-config.js', ''], ['babel-preset-expo/index.js', '']] as const) put(`../../node_modules/${name}`, text)
  for (const name of Object.keys(swapped)) swap(join(top, 'node_modules'), name)
  writeFileSync(join(top, 'metro.mjs'), "import { getDefaultConfig, mergeConfig } from '@react-native/metro-config'\nimport { mergeConfig as older } from 'metro-config'\nexport default [mergeConfig(getDefaultConfig('here'), { maxWorkers: 2 }), typeof older]\n")
  // Where Metro and what it starts run.
  process.chdir(app)
  try {
    expect((await import(/* @vite-ignore */ pathToFileURL(join(top, 'metro.mjs')).href)).default).toEqual([{ root: 'here', maxWorkers: 2 }, 'function'])
    const preset = createRequire(join(top, 'babel.config.js'))('@react-native/babel-preset')
    expect(preset('babel')).toEqual({ api: 'babel', options: {} })
    expect(preset.getPreset(null, { dev: false })).toEqual({ presets: [[preset, { dev: false }]], overrides: [] })
  } finally { process.chdir(here) }
})

test('reads a property list without what JSON can’t have', () => {
  expect(plistIn('<plist><dict><key>A &amp; B</key><integer>3</integer><key>when</key><date>2026-01-01T00:00:00Z</date><key>all</key><array><true/><data>AA==</data><string/></array></dict></plist>', 'Info.plist')).toEqual({ 'A & B': 3, all: [true, ''] })
})
