import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { parseEnv } from 'node:util'
import { brotliCompressSync, constants } from 'node:zlib'
import { type BuildOptions, escape, lock, versionOf } from '../build.ts'
import type { Check } from '../chrome.ts'
import { type Config, readConfig } from '../config.ts'
import { checkOut } from '../demo.ts'
import { inShort, openOnce, putInPlace } from '../finish.ts'
import { home } from '../home.ts'
import { describeSecrets } from '../inspect.ts'
import { policyFor } from '../live.ts'
import { closePages } from '../pages.ts'
import { isWithin } from '../paths.ts'
import { CommandError, run } from '../run.ts'
import { type BareApp, placeIcon, readBare } from './bare.ts'
import { bundleModule, placeBundle } from './bundle.ts'
import { directionOf } from './direction.ts'
import { embeddedFonts, type Font, fontRules } from './fonts.ts'
import { inspectExpo, secretsIn, tooOld } from './inspect.ts'
import { addForWeb, copyProject, membersOf, packagesOf, resolveFrom, standInsFor, versionIn } from './install.ts'
import { addressed, asOnPhone, fine, ours } from './modules.ts'
import { type NativeModule, ownModules } from './native.ts'
import { codeIn, type ExpoProject, importsIn, packageOf, readManifest, readProject } from './project.ts'
import { expoNotices, reportExpo } from './report.ts'
import { symbolModule, symbolsIn, textsIn } from './symbols.ts'

const shell = new URL('../../shell/', import.meta.url)
/** Stands for the place of the demo's files until they are written. */
const base = '/__mobile_on_web__'

/** What a build needs to know of an app's settings (app.json, app.config.js). */
export interface AppConfig { name?: string, slug?: string, orientation?: string, userInterfaceStyle?: string, sdkVersion?: string, experiments?: Record<string, unknown>, ios?: Record<string, unknown>, web?: Record<string, unknown>, [key: string]: unknown }

export async function buildExpo(folder: string, options: BuildOptions = {}): Promise<{ out: string, check?: Check }> {
  const started = Date.now(), root = resolve(folder), config = readConfig(root, options.config), project = readProject(root)
  const { isBare, isXcode } = project, asked = options.target ?? config.target
  if (asked && !isXcode) throw new Error('A target is an app of an Xcode project. An Expo project only has one app.')
  if (config.arguments.length) throw new Error(`${isBare ? 'A React Native' : 'An Expo'} app gets no launch arguments. To open it on another screen, use "path" in mobile-on-web.json.`)
  if (config.language && !/^[a-z]{2,3}(?:[-_][\w-]+)?$/i.test(config.language)) throw new Error(`"${config.language}" isn’t a language such as "de" or "pt-BR"`)
  const old = tooOld(project)
  if (old) throw new Error(old)
  const out = resolve(options.out ?? join(root, '..', `${basename(root)}-web`))
  checkOut(out, root)
  const bare = isXcode ? readBare(project, asked, config.language) : undefined
  for (const problem of bare?.problems ?? []) console.log(problem.replaceAll('`', ''))
  for (const line of unknownNames(bare?.nativeModules ?? ownModules(project), codeIn(project).map(file => readFileSync(join(root, file), 'utf8')), config)) console.log(line)
  const id = createHash('sha256').update(root).digest('hex').slice(0, 8)
  // Without links in it, because Metro compares places by their names.
  mkdirSync(join(home().builds, `expo-${basename(root).replace(/\W+/g, '-')}-${id}`), { recursive: true })
  const work = realpathSync(join(home().builds, `expo-${basename(root).replace(/\W+/g, '-')}-${id}`)), unlock = lock(work)
  try {
    return await make({ root, project, bare, config, work, out, started, fast: options.fast ?? false })
  } finally {
    unlock()
  }
}

/** A native module or view of the app in "overrides", by the name its JavaScript knows. */
const native = /^Native(Modules|Views)\.(\w+)$/

/** The module with what the app gives in place of its own native code. */
function nativeReplacements({ root, whole }: ExpoProject, app: string, tree: string, config: Config): string {
  const all: Record<string, string[]> = { Modules: [], Views: [] }
  for (const [path, file] of config.overrides) {
    const [, kind, name] = native.exec(path) ?? []
    if (!kind) continue
    if (!file) throw new Error(`The override of ${path} should name a file. Without one, its functions do nothing.`)
    // One in the project is there with the files around it, which it can use.
    const inside = join(tree, relative(whole, file)), isThere = isWithin(file, whole) && existsSync(inside), place = isThere ? inside : join(app, '.mobile-on-web/replaced', path + extname(file))
    if (!isThere) { mkdirSync(dirname(place), { recursive: true }); cpSync(file, place) }
    all[kind]!.push(`  get ${name}() { return whole(require(${JSON.stringify(relative(join(app, '.mobile-on-web/shims'), place).split(sep).join('/'))})) },\n`)
  }
  return `const whole = one => one.default ?? one\n${Object.entries(all).map(([kind, lines]) => `export const ${kind.toLowerCase()} = {\n${lines.join('')}}\n`).join('')}`
}

/** Names of native code in "overrides" that the app doesn't have, most likely a typo. It can also be that of a package, so the build goes on. */
export function unknownNames(own: NativeModule[], texts: string[], { overrides }: Pick<Config, 'overrides'>): string[] {
  const names = own.map(({ isView, name }) => `Native${isView ? 'Views' : 'Modules'}.${name}`)
  return [...overrides.keys()].filter(path => native.test(path) && !names.includes(path) && !texts.some(text => new RegExp(`\\b${native.exec(path)![2]}\\b`).test(text)))
    .map(path => `There is an override of ${path}, but that isn’t in the app’s own code. ${names.length ? `It has: ${names.join(', ')}` : 'It has no native code of its own.'}`)
}

/** Puts the app's own replacements in the copy. Those of packages are for the resolver. */
function replace(app: string, tree: string, config: Config): [string, string][] {
  const packages: [string, string][] = []
  for (const [path, file] of config.overrides) {
    const place = join(app, path)
    if (native.test(path)) continue
    if (existsSync(place) && !path.split(/[\\/]/).includes('node_modules')) {
      if (!isWithin(place, tree)) throw new Error(`The override of ${path} is for a file outside of the project`)
      if (file) cpSync(file, place)
      else rmSync(place, { recursive: true })
    } else if (/^\.|\.[cm]?[jt]sx?$/.test(path) || !file) throw new Error(`There is an override of ${path}, which isn’t in the project`)
    else {
      // In the copy, so that it can use the app's packages.
      const copy = join(app, '.mobile-on-web/replaced', path.replaceAll('/', '+') + extname(file))
      mkdirSync(dirname(copy), { recursive: true })
      cpSync(file, copy)
      packages.push([path, copy])
    }
  }
  return packages
}

/** A package itself, which finds the native modules of a file of ours when it starts. */
function onTop(inside: string, name: string, file: string): string {
  const own = `on-top/${name.replaceAll('/', '+')}.js`
  mkdirSync(join(inside, 'shims/modules/on-top'), { recursive: true })
  writeFileSync(join(inside, 'shims/modules', own), `require('../${file}')\nmodule.exports = require('real:${name}')\n`)
  return own
}

/** What the app's code asks for inside of packages, such as `package/adapters/sqlite`, by the package. It can use that before the package itself. */
export function partsAsked(texts: string[]): Map<string, string[]> {
  const asked = new Map<string, string[]>()
  for (const module of new Set(texts.flatMap(text => importsIn(text).map(one => one.module)))) {
    const name = packageOf(module)
    if (name && module.length > name.length + 1 && !/\.(?:json|css|png|jpe?g|gif|webp|svg|ttf|otf|wasm)$/.test(module)) asked.set(name, [...asked.get(name) ?? [], module])
  }
  return asked
}

/** Why Expo couldn't build it, without the colours and the code around it that only fit a wide terminal. */
function explain(error: unknown, tree: string): Error {
  if (!(error instanceof CommandError)) return error as Error
  const lines = error.output.replace(/\u001b\[[\d;]*m/g, '').replaceAll(`${tree}${sep}`, '').split('\n').filter(line => line.trim() && !/^\s+at |^(?:Starting Metro|Using \(exp|env: |Web Bundl)/.test(line))
  const first = lines.findIndex(line => /error|unable|cannot|failed/i.test(line))
  return new Error(`Expo couldn’t build the app for the web:\n${lines.slice(Math.max(0, first)).slice(0, 25).join('\n')}`)
}

/** The app's settings as it can read them on a phone, without what is only for its native side, and its icon. */
function about(app: string, exp: AppConfig): string {
  const without = (part: unknown, ...names: string[]) => Object.fromEntries(Object.entries(part ?? {}).filter(([name]) => !names.includes(name)))
  const isPicture = (file: unknown): file is string => typeof file === 'string' && /\.(?:png|jpe?g|webp)$/i.test(file) && existsSync(join(app, file))
  const own = exp.ios?.icon as { light?: string } | string | undefined, icon = [own, typeof own === 'object' ? own.light : undefined, exp.icon].find(isPicture)
  return `export const config = ${JSON.stringify({ ...exp, ios: without(exp.ios, 'config', 'googleServicesFile'), android: without(exp.android, 'config', 'googleServicesFile'), updates: without(exp.updates, 'requestHeaders', 'codeSigningCertificate', 'codeSigningMetadata') })}\nexport const icon = ${icon ? `require(${JSON.stringify(relative(join(app, '.mobile-on-web/shims'), join(app, icon)).split(sep).join('/'))})` : 'null'}\n`
}

interface Settings { exp: AppConfig, plugins: unknown[], rest: Record<string, unknown>, files: string[] }

/** An app's settings (app.json, app.config.js), as its own Expo reads them. */
async function readSettings(app: string, inside: string): Promise<Settings> {
  const settings = join(inside, 'app.json')
  try {
    await run(process.execPath, [join(inside, 'config.cjs'), app, settings], { cwd: app })
  } catch (error) {
    const needsVariables = readdirSync(app).some(name => /^app\.config\.\w+$/.test(name) && readFileSync(join(app, name), 'utf8').includes('process.env'))
    throw new Error(`The app’s settings (app.json or app.config) can’t be read: ${(error as CommandError).output.trim()}${needsVariables ? '\nThey use variables. Set those that are missing in a .env file, or in front of the command.' : ''}`)
  }
  return JSON.parse(readFileSync(settings, 'utf8'))
}

/** Those of an app without Expo, which are in its Xcode project. What its app.json has is for its own code. */
function settingsOf({ exp, icon }: BareApp, app: string, expo: string): Settings {
  // Expo would take a file with this name for its settings. Under another one that an iPhone also takes, the app's code still finds it,
  // and with its ending written out through the resolver.
  for (const name of readdirSync(app)) if (/^app\.config\.(?:[cm]?[jt]s|json)$/.test(name)) renameSync(join(app, name), join(app, name.replace('app.config', 'app.config.native')))
  const file = join(app, 'app.json'), { expo: _, ...rest } = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown> : {}
  return { exp: { ...exp, slug: 'app', sdkVersion: `${Number.parseInt(expo, 10)}.0.0`, ...icon ? { icon: placeIcon(icon, app) } : {} }, plugins: [], rest, files: [] }
}

interface Making { root: string, project: ExpoProject, bare: BareApp | undefined, config: Config, work: string, out: string, started: number, fast: boolean }

async function make({ root, project, bare, config, work, out, started, fast }: Making): Promise<{ out: string, check?: Check }> {
  const packages = await packagesOf(project, work)
  const installed = join(packages, relative(project.whole, root))
  const { folder: web, added } = await addForWeb(installed, work, project.isBare)
  const tree = join(work, 'tree'), app = copyProject(project, packages, web, tree, added), inside = join(app, '.mobile-on-web')
  // The app's own page for browsers can ask for files from anywhere, and a phone never shows it.
  rmSync(join(app, 'public/index.html'), { force: true })
  // Only the .cjs files are for the build itself. The rest is for the app.
  for (const name of readdirSync(ours)) cpSync(join(ours, name), join(inside, name.endsWith('.cjs') ? '' : 'shims', name), { recursive: true })
  const texts = [...textsIn(project.whole, project)], table = JSON.parse(readFileSync(join(ours, 'symbols/table.json'), 'utf8'))
  writeFileSync(join(inside, 'shims/symbols/data.js'), symbolModule(symbolsIn(texts, table), table))
  const replaced = replace(app, tree, config)

  const { exp, plugins, rest, files } = bare ? settingsOf(bare, app, versionIn(app, 'expo')!) : await readSettings(app, inside)
  for (const file of files) rmSync(file, { force: true })
  if (exp.experiments?.reactServerComponentRoutes || exp.experiments?.reactServerFunctions) throw new Error('This app’s screens are made on a server (React Server Components), which a demo doesn’t have.')
  // The app's code can read the file as well, and a name next to Expo's settings is the one it registers itself with.
  const { favicon: _, ...forWeb } = exp.web ?? {}, { typedRoutes: __, ...experiments } = exp.experiments ?? {}
  writeFileSync(join(app, 'app.json'), JSON.stringify({ ...rest, expo: { ...exp, platforms: ['ios', 'web'], web: { ...forWeb, bundler: 'metro', output: 'single' }, experiments: { ...experiments, baseUrl: base } } }))

  const manifest = readManifest(app)!, main = bare?.entry ?? manifest.main ?? 'expo/AppEntry.js'
  const starts = /^(?:\.\/)?(?:node_modules\/)?(expo\/AppEntry|expo-router\/entry)(?:\.js)?$/.exec(main)?.[1]
  // What the app's own Expo makes looks like the iOS it is made for: with Liquid Glass since SDK 54.
  // An app can ask iOS to keep the look from before that.
  const glass = Number.parseInt(exp.sdkVersion ?? '', 10) >= 54 && (exp.ios?.infoPlist as Record<string, unknown> | undefined)?.UIDesignRequiresCompatibility !== true
  const router = (exp.extra as { router?: { origin?: unknown, generatedOrigin?: unknown } } | undefined)?.router, origin = router?.origin ?? router?.generatedOrigin
  const madeFor = { glass, isLayered: !!versionIn(installed, 'uniwind'), scheme: exp.scheme ?? exp.ios?.bundleIdentifier ?? null, origin: typeof origin === 'string' ? origin : null, direction: directionOf(project, exp, plugins) }
  writeFileSync(join(inside, 'shims/made-for.js'), Object.entries(madeFor).map(([name, value]) => `export const ${name} = ${JSON.stringify(value)}\n`).join(''))
  // What react-native-config takes into an app.
  const envFile = join(project.root, process.env.ENVFILE ?? bare?.envFile ?? '.env')
  writeFileSync(join(inside, 'shims/about.js'), `${about(app, exp)}export const env = ${JSON.stringify(project.manifest.dependencies?.['react-native-config'] && existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {})}\n`)
  // Every app has these, so they aren't next to its settings and its icon, which only some need.
  writeFileSync(join(inside, 'shims/replaced.js'), `${nativeReplacements(project, app, tree, config)}export const ownModules = ${JSON.stringify((bare?.nativeModules ?? ownModules(project)).map(({ file: _, line: __, ...one }) => one))}\n`)
  writeFileSync(join(inside, 'shims/bundle.js'), bundleModule(bare?.bundle ?? { pictures: {}, colors: {}, files: {}, unseen: [] }))
  // Where the native code doesn't say it, it is most often the name in app.json.
  const registered = bare && (bare.module ?? (typeof rest.name === 'string' ? rest.name : undefined))
  const first = starts === 'expo/AppEntry' ? "require('expo').registerRootComponent(require('../App').default)" : `require('${starts ?? (existsSync(join(app, main)) || !resolveFrom(app, main) ? `../${main.replace(/^\.\//, '')}` : main)}'); require('./shims/react-native/AppRegistry').runRegistered(${registered || bare?.props ? [registered, ...bare?.props ? [bare.props] : []].map(one => JSON.stringify(one) ?? 'undefined').join(', ') : ''})`
  // It has had its own name since version 2.15.
  const skia = ['react-native-skia', '@shopify/react-native-skia'].find(name => ({ ...manifest.dependencies, ...manifest.devDependencies })[name] && resolveFrom(app, `${name}/package.json`)), canvasKit = skia && resolveFrom(dirname(resolveFrom(app, `${skia}/package.json`)!), 'canvaskit-wasm/bin/full/canvaskit.wasm')
  writeFileSync(join(inside, 'entry.js'), "require('./shims/react-native/start')\n" + (canvasKit
    // Skia asks for what it draws with while the app’s code starts, so that has to be there before.
    ? `require('${skia}/lib/module/web/LoadSkiaWeb').LoadSkiaWeb({ locateFile: () => require('./shims/react-native/inside/pictures').resolve(require(${JSON.stringify(canvasKit)})).uri }).then(() => { ${first} })\n`
    : `${first}\n`))
  writeFileSync(join(app, 'package.json'), JSON.stringify({ ...manifest, main: './.mobile-on-web/entry.js' }))
  const metro = ['metro.config.js', 'metro.config.cjs', 'metro.config.mjs', 'metro.config.ts'].find(name => existsSync(join(app, name)))
  const isLinked = packages === project.whole
  const used = standInsFor(installed), inner = partsAsked(texts)
  writeFileSync(join(inside, 'settings.json'), JSON.stringify({
    // On a phone, Expo leaves CSS out. What makes styles of it there has it, and so do web pages in the app.
    hasCss: ['nativewind', 'uniwind', 'tailwindcss', 'react-native-css', 'react-native-css-interop', '@tamagui/core'].some(name => [installed, packages].some(at => existsSync(join(at, 'node_modules', name)))) || texts.some(text => /^\s*(["'])use dom\1/m.test(text)),
    tree, app, isXcode: project.isXcode, metro: metro && metro.replace('metro.config', 'metro.config.app'), replaced, addressed, asOnPhone, fine,
    standIns: used.flatMap(({ names, file, native }) => (file ? [...names, ...native ? names.flatMap(name => inner.get(name) ?? []).filter(name => !used.some(one => one.names.includes(name))) : []].map(name => [name, native ? onTop(inside, name, file) : file]) : [])), parts: used.flatMap(({ names, parts = {} }) => Object.entries(parts).map(([part, file]) => [`${names[0]}/${part}`, file])), native: used.flatMap(({ names, native }) => (native ? names : [])),
    watched: [...isLinked ? [realpathSync(project.whole)] : membersOf(project).map(member => join(packages, member, 'node_modules')).filter(existsSync), ...web ? [web] : []],
    hasPush: texts.some(text => text.includes('PushNotificationIOS')),
    hasOldIcons: !!bare && existsSync(join(installed, 'node_modules/react-native-vector-icons')),
    modules: [...new Set([join(installed, 'node_modules'), join(packages, 'node_modules')])].filter(existsSync).concat(web ?? []),
  }))
  if (metro) renameSync(join(app, metro), join(app, metro.replace('metro.config', 'metro.config.app')))
  writeFileSync(join(app, 'metro.config.cjs'), "module.exports = require('./.mobile-on-web/metro.cjs')\n")

  console.log(`Building ${config.name ?? exp.name ?? basename(root)} with ${project.isBare ? `React Native ${versionIn(app, 'react-native')}` : `Expo ${versionIn(app, 'expo')}`}.`)
  // SDK 53 only writes to a folder in the project.
  const made = join(inside, 'made'), temporary = join(work, 'tmp')
  mkdirSync(temporary, { recursive: true })
  const cli = resolveFrom(app, 'expo/bin/cli') ?? join(dirname(resolveFrom(app, 'expo/package.json')!), 'bin/cli')
  let output = ''
  try {
    output = await run(process.execPath, [cli, 'export', '--platform', 'web', '--output-dir', made, '--clear', ...fast ? ['--no-minify'] : []], {
      // A folder of its own for what it keeps, because "clear" is for all of it.
      cwd: app, env: { CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1', NO_COLOR: '1', FORCE_COLOR: '0', TMPDIR: temporary, NODE_ENV: 'production' },
    })
  } catch (error) {
    throw explain(error, app)
  } finally {
    writeFileSync(join(work, 'build.log'), output)
  }
  const { missing, packages: folders, standIns: stoodIn, replaced: asked, ours: own } = JSON.parse(readFileSync(join(inside, 'used.json'), 'utf8')) as { missing: [string, string[]][], packages: string[], standIns: string[], replaced: string[], ours: string[] }
  // Most likely a typo. Only the bundle knows, because a package can be one that only another package can find.
  const unused = replaced.map(([name]) => name).filter(name => !asked.includes(name))
  for (const name of unused) console.log(`There is an override of ${name}, but nothing in the app asks for that package.`)
  if (missing.length) {
    // With the line, where it is the app's own code that asks for it.
    const place = (file: string, name: string) => {
      const line = existsSync(join(root, file)) && importsIn(readFileSync(join(root, file), 'utf8')).find(one => one.module === name)?.line
      return line ? `${file}:${line}` : file
    }
    throw new Error(['The app uses packages with native code that have no browser version:', ...missing.flatMap(([name, from]) => [`  ${name}`, ...from.slice(0, 5).map(one => `    ${place(one, name)}`)]),
      'Give each a replacement under "overrides" in mobile-on-web.json, such as "' + missing[0]![0] + '": "demo/replacement.js".'].join('\n'))
  }

  const next = join(work, 'next'), site = join(next, 'site')
  rmSync(next, { recursive: true, force: true })
  const name = config.name ?? exp.name ?? exp.slug ?? manifest.name ?? basename(root)
  const fonts = embeddedFonts(root, [join(installed, 'node_modules'), join(packages, 'node_modules')], project.manifest, exp, plugins, bare?.fonts)
  const { bytes, compressed, isRounded } = writePage({ site, made, name, exp, config, fonts, calls: used.some(({ names, file }) => file === 'webrtc.js' && names.some(name => stoodIn.includes(name))) })
  if (bare) placeBundle(bare.bundle, join(site, 'app'))
  writeFileSync(join(site, 'NOTICES.txt'), expoNotices(folders, own, isRounded))
  writeFileSync(join(next, 'embed.html'), readFileSync(new URL('embed.html', shell), 'utf8').replaceAll('{{name}}', () => escape(name)))
  const { check, unchecked } = await openOnce(site, next, config)
  const report = inspectExpo(project, bare, config), [from] = bare ? [] : files.map(file => relative(app, file))
  if (from) report.secrets.push(...secretsIn(exp.extra, from, readFileSync(join(root, from), 'utf8')))
  writeFileSync(join(next, 'REPORT.md'), reportExpo({
    name, report: { ...report, version: versionIn(app, report.kind) ?? report.version }, config: { ...config, overrides: new Map([...config.overrides].filter(([path]) => !unused.includes(path))) }, added, bytes, compressed, fast, check, unchecked: inShort(unchecked),
    used: used.map(one => ({ ...one, names: one.names.filter(name => stoodIn.includes(name)) })).filter(one => one.names.length),
  }))
  putInPlace({ out, root, next, started, check, unchecked })
  if (config.live.length) console.log(`It talks to: ${config.live.map(one => one.host).join(', ')}`)
  if (report.secrets.length) console.log(describeSecrets(report.secrets).join('\n'))
  return { out, check }
}

/** Every file below a folder, with `/` between the names. */
const filesIn = (folder: string) => readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(name => statSync(join(folder, name)).isFile()).map(name => name.split(sep).join('/')).sort()

/** The demo's own pages around what Expo made. Its addresses start at the top of a site, and a demo can be in any folder. */
function writePage({ site, made, name, exp, config, fonts, calls }: { site: string, made: string, name: string, exp: AppConfig, config: Config, fonts: { own: Font[], icons: Font[] }, calls: boolean }) {
  const app = join(site, 'app'), html = readFileSync(join(made, 'index.html'), 'utf8')
  // Not `_expo`: some hosts leave out folders with such a name.
  const placeOf = (file: string) => file.replace(/^_expo\/static\//, 'code/').replace(/^_expo\//, 'code/')
  const isText = (file: string) => /\.(?:js|css|json|html)$/.test(file)
  const here = (text: string, from: string) => text
    .replaceAll(`${base}/_expo/static/`, `${from}code/`).replaceAll(`${base}/_expo/`, `${from}code/`).replaceAll(`${base}/assets`, `${from}assets`).replaceAll(base, '')
    // The room a phone's own bars take. A page in a frame is never told.
    .replace(/(?:env|constant)\(safe-area-inset-(top|left|bottom|right)\)/g, (one, side) => `var(--safe-${side},${one})`)
  // Uniwind's classes for iPhones and for browsers.
  const styled = (text: string) => text.replace(/@media (?:ios|native)\b/g, '@media all').replace(/@supports selector\(div\s*>\s*div\)/g, '@media not all')
  for (const file of filesIn(made)) {
    if (['index.html', 'metadata.json'].includes(file) || file.endsWith('.map')) continue
    const place = join(app, placeOf(file))
    mkdirSync(dirname(place), { recursive: true })
    const text = isText(file) && !file.startsWith('assets/') ? readFileSync(join(made, file), 'utf8') : undefined
    writeFileSync(place, text === undefined ? readFileSync(join(made, file)) : file.endsWith('.css') ? styled(here(text, '../'.repeat(placeOf(file).split('/').length - 1))) : here(text, 'app/'))
  }
  const requests = config.requests.map(({ url, method, status, file }, index) => {
    const saved = `requests/${index + 1}${extname(file)}`
    mkdirSync(join(app, 'requests'), { recursive: true })
    cpSync(realpathSync(file), join(app, saved))
    return { url, method, status, file: `app/${saved}` }
  })
  writeFileSync(join(app, 'demo.js'), readFileSync(new URL('demo.js', shell)))
  mkdirSync(join(app, 'fonts'), { recursive: true })
  cpSync(new URL('fonts/inter.woff2', shell), join(app, 'fonts/inter.woff2'))

  const placed = (address: string) => `app/${placeOf(address.replace(`${base}/`, ''))}`
  const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(([, address]) => placed(address!))
  const styles = [...html.matchAll(/<link[^>]*\shref="([^"]+\.css)"/g)].map(([, address]) => placed(address!))
  const json = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c')
  const code = scripts.map(file => readFileSync(join(site, file))), bytes = code.reduce((sum, one) => sum + one.length, 0)
  const texts = filesIn(app).filter(file => /\.(?:js|css)$/.test(file)).map(file => ({ isStyle: file.endsWith('.css'), text: readFileSync(join(app, file), 'utf8') }))
  // The rounded design has a font of its own, for apps that ask for it. Our own list of fonts has the name as well, as a key.
  const isRounded = texts.some(({ isStyle, text }) => (isStyle ? /ui-rounded/ : /(["'`])(?:ui-rounded|SF ?Pro ?Rounded)[\w-]*\1(?!\s*:)/i).test(text))
  const weights = isRounded ? [400, 500, 600, 700] : []
  for (const weight of weights) cpSync(new URL(`fonts/open-runde-${weight}.woff2`, shell), join(app, `fonts/open-runde-${weight}.woff2`))
  // What the app has in it on a phone. Of a package with many icons only the kinds that are used.
  // Font Awesome puts its names together, from FontAwesome5 and what comes after that.
  const isNamed = (name: string | undefined) => name !== undefined && texts.some(({ text }) => [`"${name}"`, `'${name}'`, `${name}\${`].some(one => text.includes(one)))
  const embedded = [...fonts.own, ...fonts.icons.filter(font => isNamed(font.name) || isNamed(font.family) || isNamed(/^FontAwesome\d/.exec(font.name)?.[0]))]
  const placeOfFont = (font: Font) => `app/fonts/${embedded.indexOf(font) + 1}${extname(font.file).toLowerCase()}`
  for (const font of embedded) cpSync(font.file, join(site, placeOfFont(font)))
  const setup = json({ requests, live: config.live, pages: closePages(app, config.live), language: config.language, path: config.path, calls: calls || undefined }), version = versionOf(app)
  const style = exp.ios?.userInterfaceStyle ?? exp.userInterfaceStyle
  const values: Record<string, string> = {
    name: escape(name), version, policy: policyFor(config.live), setup, bytes: String(bytes), scripts: json([...new Set(scripts)]),
    styles: [...new Set(styles)].map(file => `<link rel="stylesheet" href="${escape(file)}?v=${version}">`).join('\n'),
    scheme: style === 'automatic' ? 'light dark' : style === 'dark' ? 'dark' : 'light',
    fonts: weights.map(weight => `@font-face { font-family: "Demo Rounded"; src: url("app/fonts/open-runde-${weight}.woff2?v=${version}") format("woff2"); font-weight: ${weight}; ascent-override: 97%; descent-override: 24%; line-gap-override: 0% }`).concat(fontRules(embedded, font => `${placeOfFont(font)}?v=${version}`)).join('\n'),
    orientation: exp.orientation === 'landscape' ? 'landscape' : exp.orientation === 'portrait' ? 'portrait' : '',
  }
  for (const [page, from] of [['index.html', 'index.html'], ['app.html', 'expo.html']] as const) {
    writeFileSync(join(site, page), readFileSync(new URL(from, shell), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key]!))
  }
  return { bytes, isRounded, compressed: brotliCompressSync(Buffer.concat(code), { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }).length }
}
