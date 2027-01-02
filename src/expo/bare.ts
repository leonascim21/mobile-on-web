import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { parseEnv } from 'node:util'
import { codeOf, decode, languageOf, readStrings, sameLanguage } from '../texts.ts'
import { binaryPlistIn, infoFrom, type Json, plistIn } from '../xcode/info.ts'
import { type AppTarget, findXcodeprojs, readAppTargets } from '../xcode/project.ts'
import type { AppConfig } from './build.ts'
import { type Bundle, bundleOf } from './bundle.ts'
import { type NativeModule, nativeCode, ownModules, startIn } from './native.ts'
import { type ExpoProject, withoutComments } from './project.ts'

/** What builds an app that has no Expo of its own, by the React Native it is made for, and the day from which all it needs itself is. */
const tools: { from: number, expo: string, web: string, runtime: string, /** What Expo leaves to React Native, where it does. */ more?: Record<string, string> }[] = [
  { from: 73, expo: '50.0.21', web: '0.19.13', runtime: '3.1.3', more: { metro: '0.80.12', '@react-native/js-polyfills': '0.73.1', '@react-native-community/cli-server-api': '12.3.7' } },
  { from: 74, expo: '51.0.39', web: '0.19.13', runtime: '3.2.3', more: { metro: '0.80.12', '@react-native/js-polyfills': '0.74.89', '@react-native-community/cli-server-api': '13.6.9' } },
  { from: 75, expo: '52.0.49', web: '0.19.13', runtime: '4.0.1', more: { metro: '0.81.5', '@react-native/js-polyfills': '0.76.9' } },
  { from: 78, expo: '53.0.27', web: '0.20.0', runtime: '5.0.5', more: { metro: '0.82.5', '@react-native/js-polyfills': '0.79.6' } },
  { from: 80, expo: '54.0.38', web: '0.21.2', runtime: '6.1.2' },
  { from: 82, expo: '55.0.32', web: '0.21.2', runtime: '55.0.12' },
  { from: 85, expo: '56.0.24', web: '0.21.2', runtime: '56.0.21' },
  { from: 86, expo: '57.0.34', web: '0.21.2', runtime: '57.0.19' },
  { from: 88, expo: '58.1.5', web: '0.21.4', runtime: '58.0.19' },
]
export const toolsDay = '2026-12-30'

/** The packages that build an app made for a version of React Native. */
export function toolsFor(version: string): { sdk: number, packages: Record<string, string> } {
  const [major = 0, minor = 0] = /\d[\d.]*/.exec(version)?.[0].split('.').map(Number) ?? []
  // While its packages aren't installed, the version can be somewhere else, such as in a catalog of pnpm (`catalog:`). Once they are, it is looked at again.
  const found = /\d/.test(version) ? tools.findLast(({ from }) => major > 0 || minor >= from) : tools.at(-1)
  if (!found) throw new Error(`This app is made with React Native ${version}, and demos work with 0.${tools[0]!.from} and later. Update it first: https://reactnative.dev/docs/upgrading`)
  return { sdk: Number.parseInt(found.expo, 10), packages: { expo: found.expo, 'react-native-web': found.web, '@expo/metro-runtime': found.runtime, ...found.more } }
}

/**
 * What the tools of an app without Expo start from, and what does the same with a browser in mind. Expo is next to the app, which is
 * the folder they run in. Settings at the top of a workspace ask from further up, where another app's Expo can be. Node only finds names
 * for `import { … }` that are given to `exports` one by one.
 */
export const swapped: Record<string, string> = {
  '@react-native/babel-preset': `const path = require('node:path')
const preset = require(require.resolve('babel-preset-expo', { paths: [path.dirname(require.resolve('expo/package.json', { paths: [process.cwd(), __dirname] }))] }))
// An app that has its own way to make elements says so here.
module.exports = (api, { useTransformReactJSXExperimental } = {}) => preset(api, { useTransformReactJSXExperimental })
// Presets that build on it add to what this gives.
module.exports.getPreset = (_, options) => ({ presets: [[module.exports, options]], overrides: [] })
`,
  '@react-native/metro-config': `const path = require('node:path')
const expo = path.dirname(require.resolve('expo/package.json', { paths: [process.cwd(), __dirname] }))
const { getDefaultConfig } = require(path.join(expo, 'metro-config'))
const join = (all, more) => {
  const next = typeof more === 'function' ? more(all) : more
  if (!next) return all
  const parts = ['cacheStores', 'resolver', 'serializer', 'transformer', 'server', 'symbolicator', 'watcher']
  return { ...all, ...next, ...Object.fromEntries(parts.filter(name => next[name] && typeof next[name] === 'object' && !Array.isArray(next[name])).map(name => [name, { ...all[name], ...next[name] }])) }
}
exports.mergeConfig = (first, ...more) => (more.some(one => typeof one?.then === 'function') || typeof first?.then === 'function' ? Promise.all([first, ...more]).then(all => all.reduce(join)) : more.reduce(join, first))
exports.getDefaultConfig = folder => getDefaultConfig(folder)
`,
}
/** Metro's own settings, which older apps start from. */
swapped['metro-config'] = `const own = require('../@react-native/metro-config')
let real = {}
try { real = require(require.resolve('metro-config', { paths: [require('node:path').dirname(require.resolve('expo/package.json', { paths: [process.cwd(), __dirname] }))] })) } catch { /* Then only what most use. */ }
// Older tools of Expo take it from here as well, with what is on the function.
const all = Object.assign(exports, { ...own, ...real })
exports.mergeConfig = all.mergeConfig
exports.getDefaultConfig = Object.assign(async folder => own.getDefaultConfig(folder ?? process.cwd()), all.getDefaultConfig)
`
/** Files in those packages that apps also ask for by their paths. */
const insideSwapped: Record<string, Record<string, string>> = {
  'metro-config': Object.fromEntries(['src/defaults/exclusionList', 'private/defaults/exclusionList', 'src/defaults/blacklist'].map(name => [name, `const source = one => (one instanceof RegExp ? one.source : one.replace(/[\\\\^$.*+?()[\\]{}|]/g, '\\\\$&')).replaceAll('/', require('node:path').sep)
module.exports = (more = []) => new RegExp(\`(\${[/\\/__tests__\\/.*/, ...more].map(source).join('|')})$\`)
module.exports.default = module.exports
`])),
}
swapped['metro-react-native-babel-preset'] = swapped['@react-native/babel-preset']!

/** Puts one of `swapped` in a folder with packages. */
export function swap(modules: string, name: string) {
  const folder = join(modules, name)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, version: '0.0.0', main: 'index.js' }))
  writeFileSync(join(folder, 'index.js'), swapped[name]!)
  for (const [file, text] of Object.entries(insideSwapped[name] ?? {})) { mkdirSync(dirname(join(folder, file)), { recursive: true }); writeFileSync(join(folder, `${file}.js`), text) }
}

const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter(isText) : isText(value) ? value.split(/\s+/) : [])

/** The largest picture of the icon that Xcode gives the app: in one of the `catalogs` of its target, or anywhere below `folder`. */
function iconOf(folder: string, name: string, catalogs: string[]): string | undefined {
  const look = (folder: string, depth: number): string | undefined => {
    if (!existsSync(folder)) return
    for (const entry of readdirSync(folder, { withFileTypes: true }).filter(entry => entry.isDirectory()).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (/^(?:Pods|build|DerivedData)$/.test(entry.name)) continue
      if (entry.name === `${name}.appiconset`) return join(folder, entry.name)
      const found = depth > 0 ? look(join(folder, entry.name), depth - 1) : undefined
      if (found) return found
    }
  }
  const set = [...catalogs.map(one => look(one, 2)), look(folder, 4)].find(found => found !== undefined)
  if (!set || !existsSync(join(set, 'Contents.json'))) return
  try {
    const { images = [] } = JSON.parse(readFileSync(join(set, 'Contents.json'), 'utf8')) as { images?: { filename?: string, size?: string, scale?: string, appearances?: unknown }[] }
    const size = ({ size, scale }: { size?: string, scale?: string }) => Number.parseFloat(size ?? '0') * Number.parseFloat(scale ?? '1')
    const [largest] = images.filter(one => one.filename && !one.appearances && existsSync(join(set, one.filename))).sort((a, b) => size(b) - size(a))
    return largest && join(set, largest.filename!)
  } catch { /* Then it has none. */ }
}

export interface BareApp {
  /** The same settings as app.json has in an Expo app, from the Xcode project. */
  exp: AppConfig
  icon?: string
  /** The file it starts with, the name it starts the app by, and what it gives the app then, if its native code says so. */
  entry: string
  module?: string
  props?: Record<string, Json>
  nativeModules: NativeModule[]
  /** Its Info.plist, or the Xcode project if all of that is in there, from the project's folder. */
  infoFile?: string
  bundle: Bundle
  /** Fonts of its own that its settings for React Native name. */
  fonts: string[]
  /** The file with the variables of react-native-config, from the project's folder. */
  envFile: string
  /** What couldn't be read, or only in part. */
  problems: string[]
}

/** What the app's react-native.config.js says, as far as it is written out. It can have anything in it, so it doesn't run. */
function ownConfig(root: string): { ios: string, assets: string[] } {
  const file = ['js', 'cjs', 'mjs', 'ts'].map(kind => join(root, `react-native.config.${kind}`)).find(existsSync), text = file ? withoutComments(readFileSync(file, 'utf8')) : ''
  const [, folder] = /\bios\s*:\s*\{[^{}]*?\bsourceDir\s*:\s*["'`]([^"'`]+)["'`]/.exec(text) ?? [], assets = [...(/\bassets\s*:\s*\[([^\]]*)\]/.exec(text)?.[1] ?? '').matchAll(/["'`]([^"'`]+)["'`]/g)].map(([, one]) => one!)
  return { ios: join(root, folder ?? 'ios'), assets: assets.filter(one => existsSync(join(root, one))) }
}

/** The Xcode project of the app, where there can be more: the one in the workspace that Xcode opens, or with the app's name. */
function projectIn(ios: string, name: string | undefined, asked: string | undefined): string | undefined {
  const all = existsSync(ios) ? findXcodeprojs(ios) : []
  if (all.length < 2) return all[0]
  const isIn = (file: string) => all.filter(one => existsSync(file) && readFileSync(file, 'utf8').includes(basename(one)))
  const inWorkspace = readdirSync(ios).filter(one => one.endsWith('.xcworkspace')).flatMap(one => isIn(join(ios, one, 'contents.xcworkspacedata')))
  const hasTarget = (one: string) => readAppTargets(one, 'Release').some(target => target.name === asked)
  return (asked ? all.find(hasTarget) ?? all.find(one => schemesOf(one, ios).some(({ name }) => name === asked)) : undefined)
    ?? all.find(one => basename(one, '.xcodeproj') === name) ?? [...isIn(join(ios, 'Podfile')), ...inWorkspace].find(one => readAppTargets(one, 'Release').length) ?? all.find(one => readAppTargets(one, 'Release').length) ?? all[0]
}

interface Scheme { name: string, /** The app it builds. */ target?: string, /** How, for the App Store. */ configuration?: string, envFile?: string }

/** The schemes that are kept with a project. Many apps have one for each of their servers. */
function schemesOf(project: string, ios: string): Scheme[] {
  const folders = [project, ...readdirSync(ios).filter(one => one.endsWith('.xcworkspace')).map(one => join(ios, one))].map(one => join(one, 'xcshareddata/xcschemes')).filter(existsSync)
  return folders.flatMap(folder => readdirSync(folder).filter(one => one.endsWith('.xcscheme')).sort().map((file): Scheme => {
    const text = readFileSync(join(folder, file), 'utf8'), of = (name: string, from = text) => new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(from)?.[1]
    const [apps = ''] = /<BuildableReference\b[^>]*\bBuildableName\s*=\s*"[^"]*\.app"[^>]*>/.exec(text) ?? [], [archive = ''] = /<ArchiveAction\b[^>]*>/.exec(text) ?? []
    // How react-native-config says which file is for which scheme.
    const envFile = /scriptText\s*=\s*"[^"]*?(\.env(?:\.[\w-]+)+)/.exec(text)?.[1]
    return { name: basename(file, '.xcscheme'), target: of('BlueprintName', apps), configuration: of('buildConfiguration', archive), envFile }
  }))
}

/** The app's own target in Xcode: the one asked for, by its name or that of a scheme, the one with the app's name, or the first. */
function targetOf(ios: string, asked: string | undefined, name: string | undefined): { project: string, base: string, target: AppTarget, scheme?: Scheme } | undefined {
  const project = projectIn(ios, name, asked), targets = project ? readAppTargets(project, 'Release') : []
  const scheme = asked && project && !targets.some(one => one.name === asked) ? schemesOf(project, ios).find(one => one.name === asked && targets.some(({ name }) => name === one.target)) : undefined
  if (asked && !scheme && !targets.some(one => one.name === asked)) {
    const names = [...new Set([...targets.map(one => one.name), ...project ? schemesOf(project, ios).filter(one => targets.some(({ name }) => name === one.target)).map(one => one.name) : []])]
    throw new Error(`There is no app target or scheme called "${asked}"${names.length ? `. There is: ${names.join(', ')}` : ', because there is no Xcode project in the ios folder'}`)
  }
  const all = scheme?.configuration && project ? readAppTargets(project, scheme.configuration) : targets
  const target = all.find(one => one.name === (scheme?.target ?? asked ?? name)) ?? all[0]
  return target && { project: project!, base: dirname(project!), target, scheme }
}

/** What an Info.plist says, however it is written. */
function readInfo(file: string, name: string, problems: string[]): Record<string, Json> {
  try {
    const bytes = readFileSync(file), found = bytes.toString('latin1', 0, 6) === 'bplist' ? binaryPlistIn(bytes) : plistIn(decode(bytes), name)
    if (typeof found === 'object' && !Array.isArray(found)) return found
  } catch { /* Then it counts as not there. */ }
  problems.push(`\`${name}\` couldn’t be read, so the demo goes without what it says, such as the app’s name or how it turns.`)
  return {}
}

/** The texts an app has for its name in a language, which go before those in its Info.plist. */
function localNames(files: string[], languages: string[]): Record<string, string> {
  for (const language of languages) {
    const found: Record<string, string> = {}
    for (const file of files) {
      try {
        if (file.endsWith('.xcstrings')) {
          const { strings = {} } = JSON.parse(readFileSync(file, 'utf8')) as { strings?: Record<string, { localizations?: Record<string, { stringUnit?: { value?: string } }> }> }
          for (const [key, one] of Object.entries(strings)) { const text = one.localizations?.[language]?.stringUnit?.value; if (text) found[key] = text }
        } else if (sameLanguage(languageOf(file), language)) Object.assign(found, Object.fromEntries(readStrings(readFileSync(file))))
      } catch { /* A file that is broken has no names. */ }
    }
    if (found.CFBundleDisplayName ?? found.CFBundleName) return found
  }
  return {}
}

/** What Xcode and the app's native code say of an app without Expo. */
export function readBare(project: ExpoProject, asked?: string, language?: string): BareApp {
  const { root, manifest } = project, problems: string[] = [], { ios, assets } = ownConfig(root)
  const file = join(root, 'app.json'), own = ((): Record<string, unknown> => { try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {} } catch (error) { throw new Error(`${file} can’t be read: ${(error as Error).message}`) } })()
  const found = targetOf(ios, asked, isText(own.name) ? own.name : undefined), envFile = process.env.ENVFILE ?? found?.scheme?.envFile ?? '.env'
  let info: Record<string, Json> = {}, infoFile: string | undefined
  if (found) {
    const { base, target } = found, file = target.infoFile && join(base, target.infoFile)
    infoFile = relative(root, file && existsSync(file) ? file : join(found.project, 'project.pbxproj'))
    // react-native-config also gives its variables to Xcode.
    const variables = manifest.dependencies?.['react-native-config'] && existsSync(join(root, envFile)) ? parseEnv(readFileSync(join(root, envFile), 'utf8')) as Record<string, string> : {}
    info = infoFrom({ ...target, settings: { ...variables, ...target.settings } }, file && existsSync(file) ? readInfo(file, relative(root, file), problems) : {})
  }
  const about = (key: string) => (isText(info[key]) ? info[key] : undefined)
  // Each of these can have another setting for iPads.
  const turns = [info['UISupportedInterfaceOrientations~iphone'], info.UISupportedInterfaceOrientations_iPhone, info.UISupportedInterfaceOrientations].map(texts).find(all => all.length) ?? []
  const isPortrait = (one: string) => one.includes('Portrait'), style = about('UIUserInterfaceStyle')
  const schemes = (Array.isArray(info.CFBundleURLTypes) ? info.CFBundleURLTypes : []).flatMap(one => texts((one as Record<string, Json>).CFBundleURLSchemes))
  const resources = found?.target.resources.map(path => join(found.base, path)) ?? []
  const below = existsSync(ios) ? readdirSync(ios, { recursive: true, encoding: 'utf8' }).filter(path => !/(?:^|[\\/])(?:Pods|build|DerivedData)[\\/]/.test(path)) : []
  const catalogs = resources.filter(path => path.endsWith('.xcstrings') && existsSync(path)).flatMap(path => { try { return Object.values((JSON.parse(readFileSync(path, 'utf8')) as { strings?: Record<string, { localizations?: object }> }).strings ?? {}).flatMap(one => Object.keys(one.localizations ?? {})) } catch { return [] } })
  const languages = [...below.filter(path => path.endsWith('.lproj')).map(path => codeOf(basename(path, '.lproj'))), ...catalogs].filter(one => one !== 'Base')
  const named = (path: string) => /InfoPlist\.(?:strings|xcstrings)$/.test(path), usual = found?.target.settings.DEVELOPMENT_LANGUAGE ?? 'en', wanted = language ? [language, language.split(/[-_]/)[0]!] : []
  const local = localNames((resources.some(named) ? resources.filter(named) : below.filter(named).map(path => join(ios, path))).filter(existsSync).sort(), [...wanted, usual, 'en'])
  const exp: AppConfig = {
    name: [local.CFBundleDisplayName, about('CFBundleDisplayName'), own.displayName, local.CFBundleName, about('CFBundleName'), own.name, manifest.name, basename(root)].find(isText)!,
    ...about('CFBundleShortVersionString') ? { version: about('CFBundleShortVersionString') } : {},
    orientation: !turns.length || (turns.some(isPortrait) && turns.some(one => !isPortrait(one))) ? 'default' : turns.every(isPortrait) ? 'portrait' : 'landscape',
    userInterfaceStyle: style === 'Light' || style === 'Dark' ? style.toLowerCase() : 'automatic',
    ...schemes.length ? { scheme: schemes } : {},
    ios: {
      ...about('CFBundleIdentifier') ? { bundleIdentifier: about('CFBundleIdentifier') } : {}, ...about('CFBundleVersion') ? { buildNumber: about('CFBundleVersion') } : {},
      infoPlist: { ...info, CFBundleLocalizations: [...new Set([...texts(info.CFBundleLocalizations), ...languages])].sort() },
    },
  }

  // Of an app with several targets each can have its own start.
  const compiled = found?.target.sources.map(path => join(found.base, path)).filter(path => /\.(?:swift|mm?)$/.test(path) && existsSync(path)) ?? []
  const { root: start = 'index', module, props, isPartly } = startIn([...new Set([...compiled, ...nativeCode(ios)])], info)
  if (isPartly) problems.push('The app’s native code gives its first screen properties (`initialProps`) that it works out while it runs. The demo only has those that are written out.')
  const icon = existsSync(ios) ? iconOf(ios, found?.target.settings.ASSETCATALOG_COMPILER_APPICON_NAME ?? 'AppIcon', resources.filter(path => path.endsWith('.xcassets'))) : undefined
  const bundle = bundleOf(resources, [...wanted, usual, 'Base', 'en'])
  if (bundle.unseen.length) problems.push(`No browser shows these pictures of the asset catalog, because they aren’t PNG, JPEG or SVG: ${bundle.unseen.map(one => `\`${one}\``).join(', ')}.`)
  return { exp, entry: entryOf(project, [`ENTRY_FILE=${found?.target.settings.ENTRY_FILE ?? ''}`, ...['.xcode.env', '.xcode.env.local'].map(name => join(ios, name)).filter(existsSync).map(name => readFileSync(name, 'utf8')), ...found?.target.scripts ?? []], start), nativeModules: ownModules(project, ios, info), bundle, envFile, problems, fonts: assets, ...infoFile ? { infoFile } : {}, ...icon ? { icon } : {}, ...module ? { module } : {}, ...props ? { props } : {} }
}

/** The file an app starts with, as its native code or one of `settings` says it, which are those of its target and the scripts around its build. */
function entryOf({ root, whole, manifest }: ExpoProject, settings: string[], start: string): string {
  const plain = (path: string) => path.replace(/^\.?\//, '').replace(/\.[jt]sx?$/, '')
  // What Xcode builds for the App Store can start with another file.
  const told = settings.map(text => /\bENTRY_FILE=["']?([\w./-]+)/.exec(text.replace(/^\s*#.*/gm, ''))?.[1]).findLast(isText)
  // In a workspace the path can start at the top of that.
  const inside = relative(whole, root).split(sep).join('/'), from = plain(start), names = [...told ? [plain(told)] : [], from, ...inside && from.startsWith(`${inside}/`) ? [from.slice(inside.length + 1)] : [], 'index', ...manifest.main ? [plain(manifest.main)] : []]
  const files = [...new Set(names)].flatMap(name => ['.ios', '.native', ''].flatMap(variant => ['.js', '.jsx', '.ts', '.tsx'].map(kind => `${name}${variant}${kind}`)))
  const entry = files.find(file => existsSync(join(root, file)))
  if (!entry) throw new Error(`There is no index.js in ${root}, which a React Native app starts with. If yours starts with another file, name it as "main" in package.json.`)
  return entry
}

/** Puts the icon where the app's own settings can name it. */
export function placeIcon(icon: string, app: string): string {
  const place = `.mobile-on-web/icon${extname(icon)}`
  copyFileSync(icon, join(app, place))
  return place
}
