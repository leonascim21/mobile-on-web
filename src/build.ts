import { createHash } from 'node:crypto'
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, delimiter, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { findChrome, tryOut, type Check } from './chrome.ts'
import { type Config, readConfig } from './config.ts'
import { checkOut, swapIn } from './demo.ts'
import { explain } from './diagnostics.ts'
import { type Gone, modulesFor, nameInSwift, placeOf, type Source } from './generate/modules.ts'
import { compiledLines, inSdk, isGiven } from './generate/conditions.ts'
import { withoutWeights } from './generate/coreml.ts'
import { manifest, traitsFor, usesRounded } from './generate/package.ts'
import { podResources } from './generate/pods.ts'
import { asOnPhone, asOnWeb } from './generate/source.ts'
import { choosePins, type Wanted } from './generate/web.ts'
import { overflowsIn, widen } from './generate/wide.ts'
import { home } from './home.ts'
import { builtName, isInterface } from './interface.ts'
import { describeMissing, describePlaces, describeSecrets, inspect, type Missing, type Place, type Report } from './inspect.ts'
import { policyFor } from './live.ts'
import { closePages } from './pages.ts'
import { isWithin } from './paths.ts'
import { serve } from './preview.ts'
import { count, notices, reportFor } from './report.ts'
import { CommandError, run } from './run.ts'
import { available, simulated, working } from './runtime.ts'
import { isSetUp } from './setup.ts'
import { readSound, type Sound, soundKinds } from './sound/files.ts'
import { blank, importedModule } from './swift.ts'
import { isText, isTextBundle, nameIn, pageTexts, renameLanguages, sameLanguage, type TextBundle, textsOf, writeTexts } from './texts.ts'
import { infoFor, type Json } from './xcode/info.ts'
import { findResolved, readPins } from './xcode/pins.ts'

export interface BuildOptions {
  target?: string
  out?: string
  config?: string
  /** Skips the optimizer: much faster to build, much bigger to download. */
  fast?: boolean
}

const require = createRequire(import.meta.url)
const shell = new URL('../shell/', import.meta.url)

/** Makes a folder hold exactly these files. One that is already right isn't touched, so it isn't compiled again. */
export function sync(folder: string, files: Map<string, string | Uint8Array>) {
  // Some of the names are from packages and pods, which anybody can have written.
  for (const name of files.keys()) if (!resolve(folder, name).startsWith(resolve(folder) + sep)) throw new Error(`A file of the app or of its packages would be written outside the build’s folder: ${name}`)
  if (existsSync(folder)) {
    for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
      const path = join(folder, name)
      if (!files.has(name) && existsSync(path) && !statSync(path).isDirectory()) rmSync(path)
    }
  }
  for (const [name, content] of files) {
    const path = join(folder, name)
    if (existsSync(path) && readFileSync(path).equals(Buffer.from(content as Uint8Array))) continue
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
  }
}

/** Keeps a second build of the same app out of its work folder. Returns what lets the next one in. */
export function lock(work: string): () => void {
  const file = join(work, 'lock')
  const take = () => writeFileSync(file, String(process.pid), { flag: 'wx' })
  try {
    take()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    const owner = Number(readFileSync(file, 'utf8'))
    // In a container each build can have the same number, so our own is from an earlier one.
    if (owner !== process.pid && isRunning(owner)) throw new Error(`Another build of this app is running. If there is none, delete ${file}`)
    rmSync(file)
    take()
  }
  return () => rmSync(file, { force: true })
}

function isRunning(id: number): boolean {
  try {
    return process.kill(id, 0)
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Files whose calculations were made 64 bits wide in an earlier build, by the hash of what they were before. */
type Widened = Record<string, { hash: string, text: string, cut: number[] }>

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex')

const readWidened = (folder: string): Widened => {
  const file = join(folder, '../widened.json')
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
}

/**
 * Widens what the compiler said is too big for an `Int`. False when there was nothing to do. `written` has the files of the
 * package, and `times` how often something was widened in a line: one calculation can be inside another, but not without an
 * end, and code can have the compiler name a line that isn't the one at fault.
 */
function widenIn(folder: string, output: string, written: Set<string>, times: Map<string, number>): boolean {
  const done = readWidened(folder)
  let changed = false
  for (const [name, places] of overflowsIn(output, written)) {
    const file = join(folder, 'Sources', name)
    if (!isWithin(file, join(folder, 'Sources'))) continue
    const text = readFileSync(file, 'utf8'), again = places.filter(({ line }) => (times.get(`${name}:${line}`) ?? 0) < 5), result = widen(text, again)
    if (!result) continue
    for (const line of new Set(again.map(one => one.line))) times.set(`${name}:${line}`, (times.get(`${name}:${line}`) ?? 0) + 1)
    writeFileSync(file, result.text)
    const before = done[name]?.text === text ? done[name] : undefined
    done[name] = { hash: before?.hash ?? hashOf(text), text: result.text, cut: [...new Set([...before?.cut ?? [], ...result.cut])].sort((a, b) => a - b) }
    changed = true
  }
  if (changed) writeFileSync(join(folder, '../widened.json'), JSON.stringify(done))
  return changed
}

/** Where a number got smaller, by place in the project. */
const cutIn = (folder: string) => Object.entries(readWidened(folder))
  .flatMap(([name, { cut }]) => cut.map(line => `${name.slice(name.indexOf('/') + 1).replaceAll('_up/', '../')}:${line}`)).sort()

const codeOf = (modules: Source[]) => modules.flatMap(module => [...module.files.values()]).filter(content => typeof content === 'string').map(blank)

/** Writes the package to compile. Returns its files, by their places in `Sources`. */
function writePackage(folder: string, modules: Source[]): Set<string> {
  const { frameworks } = home()
  const files = new Map<string, string | Uint8Array>()
  for (const module of modules) for (const [name, content] of module.files) {
    const isCode = typeof content === 'string' && name.endsWith('.swift') && module.kind !== 'macro' && module.platform !== 'computer'
    files.set(join(module.name, name), isCode ? (module.platform === 'web' ? asOnWeb : asOnPhone)(content) : content)
  }
  // What a build before this one had to widen, so that it doesn't have to fail first again.
  const widened = Object.entries(readWidened(folder)).filter(([name, { hash }]) => typeof files.get(name) === 'string' && hashOf(files.get(name) as string) === hash)
  for (const [name, { text }] of widened) files.set(name, text)
  writeFileSync(join(folder, '../widened.json'), JSON.stringify(Object.fromEntries(widened)))
  sync(join(folder, 'Sources'), files)
  const pins = readFileSync(join(frameworks, 'Package.resolved'), 'utf8')
  const javaScriptKit = JSON.parse(pins).pins.find((pin: { identity: string }) => pin.identity === 'javascriptkit').state.version
  const text = manifest(modules, { frameworks, enabled: traitsFor(codeOf(modules)), javaScriptKit })
  const path = join(folder, 'Package.swift')
  if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
    writeFileSync(path, text)
    // The versions swiftui-web is tested with.
    writeFileSync(join(folder, 'Package.resolved'), pins)
  }
  return new Set([...files.keys()].map(name => name.split(sep).join('/')))
}

/** Compiles the package. Returns the folder with the page's files. */
async function compile(folder: string, product: string, fast: boolean, written: Set<string>): Promise<string> {
  const { swift, sdks, sdkName, packageOptions } = home()
  const release = [
    '-c', 'release', '-Xswiftc', '-Osize',
    // Two things that would otherwise make the download bigger: hashes for incremental builds, and
    // public declarations nobody uses (swiftui-web's scripts/build-wasm.sh).
    '-Xswiftc', '-Xfrontend', '-Xswiftc', '-disable-incremental-llvm-codegen', '-Xswiftc', '-Xfrontend', '-Xswiftc', '-internalize-at-link',
  ]
  const optimizer = dirname(require.resolve('binaryen/bin/wasm-opt'))
  const isTerminal = process.stdout.isTTY
  let shown = -1
  const progress = (line: string) => {
    const [, done, all] = /^\[(\d+) ?\/ ?(\d+)\]/.exec(line) ?? []
    const percent = done ? Math.floor(Number(done) / Number(all) * 100) : /^Optimizing the wasm/.test(line) ? 100 : -1
    if (percent <= shown) return
    shown = percent
    if (isTerminal) process.stdout.write(`\r\u001b[K${percent === 100 ? 'Optimizing' : `Compiling ${percent}%`}`)
  }
  const args = ['package', ...packageOptions, '--swift-sdks-path', sdks, '--swift-sdk', sdkName, ...(fast ? [] : release),
    'js', '--product', product, '--use-cdn', '--debug-info-format', 'none']
  const times = new Map<string, number>()
  for (let output = '', done = false; !done;) {
    try {
      output = await run(swift, args, {
        cwd: folder, onLine: progress,
        env: { NO_COLOR: '1', PATH: [dirname(swift), optimizer, process.env.PATH].join(delimiter) },
      })
      done = true
    } catch (error) {
      if (!(error instanceof CommandError)) throw error
      output = error.output
      if (!widenIn(folder, output, written, times)) throw new Error(explain(output, written))
      shown = -1
    } finally {
      if (isTerminal) process.stdout.write('\r\u001b[K')
      writeFileSync(join(folder, '../build.log'), output)
    }
  }
  return join(folder, '.build/plugins/PackageToJS/outputs/Package')
}

/** Makes sure a browser can play the app's sounds, and writes down how long they are. */
function addSounds(folder: string) {
  const sounds: Record<string, Sound> = {}, silent: string[] = []
  // Those of one language are in its folder.
  const names = readdirSync(folder).flatMap(name => (extname(name) === '.lproj' ? readdirSync(join(folder, name)).map(one => `${name}/${one}`) : [name]))
  for (const name of names.sort()) {
    if (!soundKinds.has(extname(name).toLowerCase())) continue
    try {
      const { sound, converted } = readSound(readFileSync(join(folder, name)))
      if (converted) writeFileSync(join(folder, name), converted)
      sounds[name] = sound
    } catch (error) {
      silent.push(`\`${name}\` makes no sound: it holds ${(error as Error).message}, which can’t be converted yet.`)
    }
  }
  return { sounds, silent }
}

/** The pictures and fonts that swiftui-web's scripts/assets.py left out, from what it said about them. */
export function leftOut(output: string): string[] {
  const found = new Map<string, string>()
  for (const [, name, why] of output.matchAll(/^assets: (.+?): (.+)$/gm)) {
    if (/unknown idiom|defined twice/.test(why!) || found.has(name!)) continue
    found.set(name!, /\bsips\b/.test(why!) ? 'it is a PDF, which only a Mac can convert. An SVG or PNG works everywhere' : why!)
  }
  return [...found].map(([name, why]) => `\`${name}\` is missing: ${why}.`)
}

/**
 * Copies a file or folder of the project. A link becomes a copy of what it points to: the demo goes to another computer, and
 * writing to a link would change the original. Without a filter Node keeps the links that are inside a folder, and it won't
 * copy a link over a file with the same name.
 */
const copy = (from: string, to: string, leftOut?: RegExp) => cpSync(realpathSync(from), to, { recursive: true, dereference: true, filter: path => existsSync(path) && !leftOut?.test(path) })

/**
 * Sees to it that no catalog names a file outside of its own module, which the script would put into the demo, or write to
 * such a place. A set of a package or pod from the web only has files that are in it. One of the project can name another
 * file of it, and gets a copy. Returns what was left out, for the report.
 */
export function withoutNamesOut(staged: string): string[] {
  const lost: string[] = []
  const look = (folder: string, whole: string, isFromWeb: boolean) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) if (entry.isDirectory()) look(join(folder, entry.name), whole, isFromWeb)
    // Asked for by its name, as the script does: a Mac's disk also has it then if it is written in another way.
    const file = join(folder, 'Contents.json')
    if (!/\.xcassets(?:\/|$)/i.test(folder) || !existsSync(file)) return
    const place = relative(whole, folder), module = whole === join(staged, '3-app') ? '' : ` of ${basename(whole)}`
    const allowed = (name: unknown): string | undefined => {
      if (typeof name !== 'string' || !name || name.includes('\0')) return undefined
      if (!/[/\\]/.test(name)) return name === '.' || name === '..' ? undefined : name
      const path = resolve(folder, name)
      if (isFromWeb || !path.startsWith(whole + sep) || !existsSync(path) || !statSync(path).isFile()) return undefined
      const own = `${hashOf(path).slice(0, 8)}-${basename(path)}`
      cpSync(path, join(folder, own))
      return own
    }
    const check = (value: any): void => {
      if (!value || typeof value !== 'object') return
      if (!Array.isArray(value) && Object.hasOwn(value, 'filename')) {
        const name = allowed(value.filename)
        if (name === undefined && value.filename) lost.push(`A file of \`${place}\`${module} is missing: \`${String(value.filename).replaceAll('`', "'")}\` isn’t the name of a file in there.`)
        if (name === undefined) delete value.filename
        else value.filename = name
      }
      Object.values(value).forEach(check)
    }
    let contents: unknown
    try { check(contents = JSON.parse(readFileSync(file, 'utf8'))) } catch { lost.push(`\`${place}\`${module} is missing: its Contents.json can’t be read.`); contents = {} }
    // Written again in any case, so that the script reads nothing else in it than what was looked at here.
    rmSync(file, { recursive: true })
    writeFileSync(file, JSON.stringify(contents))
  }
  for (const [kind, isFromWeb] of [['1-web', true], ['2-own', false]] as const) {
    const folder = join(staged, kind)
    if (existsSync(folder)) for (const name of readdirSync(folder)) look(join(folder, name), join(folder, name), isFromWeb)
  }
  if (existsSync(join(staged, '3-app'))) look(join(staged, '3-app'), join(staged, '3-app'), false)
  return lost
}

/**
 * The frameworks that only pretend to work here, by what the app and its own modules import. What a package from the web has
 * them for, the app may never use.
 */
export const simulatedFor = (modules: Pick<Source, 'imports' | 'from' | 'isPretended'>[]): string[] =>
  modules.filter(module => !module.from && !module.isPretended).flatMap(module => module.imports).filter(one => simulated.has(one) && !one.startsWith('_'))

/** The pictures, colors and data of packages that the demo shows another one for, because all of its catalogs become one. */
export function takenNames(staged: string, modules: Pick<Source, 'name' | 'from'>[]): string[] {
  const lost: string[] = [], seen = new Map<string, string>()
  const own = existsSync(join(staged, '3-app')) ? [['', '3-app']] : []
  // From the last to the first, as the last one counts.
  const places = [...own, ...['2-own', '1-web'].flatMap(kind => modules.filter(one => existsSync(join(staged, kind, one.name))).map(one => [one.name, join(kind, one.name)]).sort(([a], [b]) => (a! < b! ? 1 : -1)))]
  for (const [module, place] of places) {
    const mine = new Map<string, string>()
    for (const name of readdirSync(join(staged, place!), { recursive: true, encoding: 'utf8' }).sort()) {
      if (!/\.xcassets\/.*\.(?:imageset|colorset|dataset)$/.test(name)) continue
      // A folder is only part of the name if it says so.
      const inside = name.slice(name.indexOf('.xcassets/') + 10).split('/')
      const set = inside.filter((_, index) => index === inside.length - 1 || isNamespace(join(staged, place!, name, ...inside.slice(index + 1).map(() => '..')))).join('/')
      mine.set(set, hashOf(contentOf(join(staged, place!, name))))
    }
    for (const [set, content] of mine) {
      if (!seen.has(set)) seen.set(set, content)
      else if (seen.get(set) !== content) lost.push(`\`${set}\` of ${module} is missing: there is another one with that name.`)
    }
  }
  return lost
}
/** The browser's UIKit finds a picture by its name in a catalog only, and libraries often have theirs as files. */
export function addLoosePictures(folder: string, files: string[], catalog: string): void {
  const sets = new Map<string, { file: string, scale: number }[]>()
  for (const file of files) {
    const [, name, scale = '1'] = /([^/]+?)(?:@([123])x)?(?:~iphone)?\.(?:png|jpe?g|svg)$/i.exec(file) ?? []
    if (!name || /\.(?:xcassets|lproj)\/|~ipad\./.test(file)) continue
    const set = sets.get(name) ?? sets.set(name, []).get(name)!
    if (!set.some(one => one.scale === Number(scale))) set.push({ file, scale: Number(scale) })
  }
  for (const [name, all] of sets) {
    const set = join(catalog, `${name}.imageset`)
    mkdirSync(set, { recursive: true })
    for (const { file } of all) cpSync(join(folder, file), join(set, basename(file)))
    writeFileSync(join(set, 'Contents.json'), JSON.stringify({ images: all.map(({ file, scale }) => ({ filename: basename(file), idiom: 'universal', scale: `${scale}x` })), info: { author: 'xcode', version: 1 } }))
  }
}
const isNamespace = (folder: string) => {
  const contents = join(folder, 'Contents.json')
  return existsSync(contents) && /"provides-namespace"\s*:\s*true/.test(readFileSync(contents, 'utf8'))
}
const contentOf = (folder: string) => readdirSync(folder).sort().map(name => `${name}\0${statSync(join(folder, name)).isFile() ? readFileSync(join(folder, name), 'base64') : ''}\0`).join('')

/** Puts pictures, colors, fonts, texts and loose files where the browser frameworks look for them. */
async function addResources(report: Report, modules: Source[], work: string, out: string, fast: boolean, info: Record<string, Json>, texts: TextBundle[]) {
  const { frameworks } = home()
  const staged = join(work, 'resources')
  rmSync(staged, { recursive: true, force: true })
  mkdirSync(staged, { recursive: true })
  mkdirSync(out, { recursive: true })
  const byTool = new Set(['.xcassets', '.ttf', '.otf', '.ttc', '.lproj'])
  for (const path of report.target.resources) {
    // Those that are read are written again.
    if (isText.test(path) || /\.(?:xcdatamodeld?|mlmodel|mlpackage)$/.test(path)) continue
    const from = join(report.base, path), left = extname(path) === '.lproj' || isTextBundle(path) ? isText : undefined
    // Where two pictures have one name the last one counts, and the script goes by the name of the folder.
    if (byTool.has(extname(path))) copy(from, join(staged, '3-app', path.replaceAll('../', '_up/')), left)
    // Xcode puts loose files at the top of the app, whatever folder they were in, or in their language's.
    if (extname(path) !== '.xcassets') copy(from, join(out, extname(dirname(path)) === '.lproj' ? basename(dirname(path)) : '', basename(path)), left)
  }
  for (const { compiledModels = [] } of modules) for (const [name, text] of compiledModels) {
    mkdirSync(dirname(join(out, name)), { recursive: true })
    writeFileSync(join(out, name), text)
  }
  for (const module of modules) for (const name of module.files.keys()) {
    if (/\.xcassets\//.test(name)) cpSync(join(work, 'package/Sources', module.name, name), join(staged, module.from ? '1-web' : '2-own', module.name, name))
  }
  for (const module of modules) if (module.isPod) addLoosePictures(join(work, 'package/Sources', module.name), [...module.files.keys()].filter(file => file.includes(`/${podResources}/`)), join(staged, module.from ? '1-web' : '2-own', module.name, 'Loose.xcassets'))
  const lost = [...withoutNamesOut(staged), ...takenNames(staged, modules)]
  const products = join(work, 'package/.build/out/Products', `${fast ? 'Debug' : 'Release'}-webassembly-wasm32`)
  // A bundle of a package that the app had in an earlier build can still be there.
  for (const { name } of modules) {
    const bundle = join(products, `Demo_${name}.bundle`)
    if (!existsSync(bundle)) continue
    cpSync(bundle, out, {
      recursive: true, filter: (from, to) => {
        if (/\.xcassets$|\/(?:Info\.plist|PrivacyInfo\.xcprivacy)$/.test(from) || isText.test(from)) return false
        if (statSync(from).isDirectory() || !existsSync(to)) return true
        // All files of a demo are in one place, and there the app's own come first.
        if (!readFileSync(from).equals(readFileSync(to))) lost.push(`\`${relative(bundle, from)}\` of ${name} is missing: there is another file with that name.`)
        return false
      },
    })
  }
  // The files of pods are in the app itself, or in bundles of their own there.
  for (const { name, files, isPod } of modules) if (isPod) for (const file of files.keys()) {
    const place = file.split(`/${podResources}/`)[1], to = join(out, place ?? '')
    if (!place || /\.xcassets\/|(?:^|\/)(?:Info\.plist|PrivacyInfo\.xcprivacy)$/.test(place) || isText.test(place)) continue
    const from = join(work, 'package/Sources', name, file)
    if (!existsSync(to)) cpSync(from, to)
    else if (!readFileSync(from).equals(readFileSync(to))) lost.push(`\`${place}\` of ${name} is missing: there is another file with that name.`)
  }
  withoutWeights(out)
  // Storyboards and xibs are there as what the browser's UIKit reads.
  for (const name of readdirSync(out, { recursive: true, encoding: 'utf8' })) if (isInterface(name)) rmSync(join(out, name), { recursive: true })
  for (const module of modules) for (const [path, json] of module.interfaces ?? []) {
    const language = /[^/]+\.lproj(?=\/[^/]+$)/.exec(path)?.[0] ?? '', to = join(out, language, builtName(basename(path)))
    mkdirSync(dirname(to), { recursive: true })
    writeFileSync(to, json)
  }
  renameLanguages(out)
  lost.push(...leftOut(await run('python3', ['-I', join(frameworks, 'scripts/assets.py'), staged, '--js', join(out, 'manifest.js'), '--out', out])))
  cpSync(join(frameworks, 'Fixtures/Goldens/symbol/metrics-full.txt'), join(out, 'symbol-metrics.txt'))
  // Apple's licence doesn't allow publishing its fonts.
  await run('python3', ['-I', join(frameworks, 'scripts/check-fonts.py'), '--remove', out])
  const { sounds, silent } = addSounds(out)
  const written = writeTexts(out, texts)
  // A page can't look around in a folder, so the app gets a list.
  const files = readdirSync(out, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => relative(out, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter(name => !name.startsWith(`${pageTexts}/`) && !/\.xcassets\/|^(?:manifest\.js|symbol-metrics\.txt)$/.test(name)).sort()
  appendFileSync(join(out, 'manifest.js'), `Object.assign(window.__swiftuiwebAssets, ${JSON.stringify({ files, info, localizations: written.bundles[''], sourceLanguage: written.development, texts: written })})\n`)
  return { sounds, lost: [...lost, ...silent] }
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

/** The packages from the web that are in an app. */
const packagesIn = (modules: Source[], arePods = false) => [...new Map(modules.flatMap(({ from, isPod }) => from && !!isPod === arePods ? [[from.identity, from] as const] : [])).values()].sort((a, b) => (a.identity < b.identity ? -1 : 1))

/** Goes into the addresses of a demo's files, so that a browser never mixes those of two builds. */
export function versionOf(folder: string): string {
  const hash = createHash('sha256')
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' }).sort()) {
    if (statSync(join(folder, name)).isFile()) hash.update(`${name}\0`).update(readFileSync(join(folder, name)))
  }
  return hash.digest('hex').slice(0, 12)
}

/** Adds the version to the files a script imports. The page only does that for the ones it loads itself. */
export const withVersion = (code: string, version: string) =>
  code.replace(/(\b(?:from|import)\s*)(["'])(\.\.?\/[^"'?]+\.js)\2/g, (_, before: string, quote: string, path: string) => `${before}${quote}${path}?v=${version}${quote}`)

function writePage(site: string, name: string, product: string, config: Config, sounds: Record<string, Sound>, rounded: boolean) {
  const app = join(site, 'app')
  const wasm = readFileSync(join(app, `${product}.wasm`))
  const requests = config.requests.map(({ url, method, status, file }, index) => {
    const saved = `requests/${index + 1}${extname(file)}`
    copy(file, join(app, saved))
    return { url, method, status, file: `app/${saved}` }
  })
  for (const file of ['demo.js', 'sound.js', 'fonts.js']) writeFileSync(join(app, file), readFileSync(new URL(file, shell)))
  cpSync(new URL('fonts', shell), join(app, 'fonts'), { recursive: true })
  const setup = JSON.stringify({ launch: config.arguments, requests, live: config.live, pages: closePages(app, config.live), sounds, rounded, language: config.language }).replaceAll('<', '\\u003c')
  const values: Record<string, string> = {
    name: escape(name), wasm: `${product}.wasm`, bytes: String(wasm.length), setup,
    version: versionOf(app), policy: policyFor(config.live),
  }
  for (const file of ['instantiate.js', 'platforms/browser.js', ...readdirSync(join(app, 'wasi')).map(name => `wasi/${name}`)]) {
    writeFileSync(join(app, file), withVersion(readFileSync(join(app, file), 'utf8'), values.version!))
  }
  for (const page of ['index.html', 'app.html']) {
    writeFileSync(join(site, page), readFileSync(new URL(page, shell), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key]!))
  }
  return wasm.length
}

/**
 * Stops at what can't be compiled anyway, unless it is replaced or left out. The report only has an
 * approximate reading of local packages, so the modules that a build found win over it.
 */
export function checkCode(report: Report, { overrides }: Config, modules?: Source[], gone: Gone = new Map()) {
  const changed = new Map([...overrides].map(([path, file]) => [join(path), file]))
  // Resources are in there as bytes.
  const files = modules && new Set(modules.flatMap(module => [...module.files].filter(([, content]) => typeof content === 'string').map(([place]) => place)))
  const isBuilt = (file: string) => !files || files.has(placeOf(resolve(report.root, file), report.base))
  const missing = report.missing.filter(one => !modules?.some(module => nameInSwift(module.name) === one.module))
    .map(one => ({ ...one, places: one.places.filter(place => !changed.has(place.file) && isBuilt(place.file)) })).filter(one => one.places.length)
  const lost = missing.filter(one => gone.has(one.module))
  if (lost.length) {
    throw new Error(['The app uses packages that can’t be built for a browser:', ...lost.flatMap(({ module, places }) => [`  ${module}: ${gone.get(module)}`, ...describePlaces(places)]),
      'Replace these files with ones that do without it, under "overrides" in mobile-on-web.json.'].join('\n'))
  }
  if (missing.length) throw new Error(describeMissing(missing, 'The app uses frameworks with no browser version yet:').join('\n'))
  const inPackages = modules && missingInPackages(modules)
  if (inPackages?.length) {
    const lines = inPackages.flatMap(({ module, places }) => [`  ${module}${gone.has(module) ? `: ${gone.get(module)}` : ''}`, ...describePlaces(places)])
    throw new Error(['Packages the app uses need what has no browser version yet:', ...lines,
      'These files can be replaced as well, or left out with null, under "overrides" in mobile-on-web.json.'].join('\n'))
  }
  const other = report.otherLanguages.filter(file => changed.get(file) !== null && isBuilt(file))
  if (other.length) {
    throw new Error(['Only Swift can be built yet. The app also has:', ...other.slice(0, 10).map(file => `  ${file}`), ...(other.length > 10 ? [`  and ${other.length - 10} more`] : []),
      'What the app can do without can be left out with null, under "overrides" in mobile-on-web.json.'].join('\n'))
  }
}

/** What code of packages from the web imports that isn't there. */
function missingInPackages(modules: Source[]): Missing[] {
  const own = new Set(modules.map(module => nameInSwift(module.name))), found = new Map<string, Place[]>()
  for (const { from, kind, platform, files, settings } of modules) {
    if (!from || kind !== 'swift' || platform === 'computer') continue
    const flags = new Set(['SWIFT_PACKAGE', ...settings.flatMap(one => /^\.define\("(\w+)"\)$/.exec(one)?.[1] ?? [])])
    for (const [file, content] of files) if (typeof content === 'string' && file.endsWith('.swift')) {
      const lines = blank((platform === 'web' ? asOnWeb : asOnPhone)(content)).split('\n')
      const isCompiled = compiledLines(lines, flags, module => own.has(module))
      lines.forEach((line, index) => {
        const module = isCompiled[index] === true ? importedModule(line) : undefined
        if (module && !own.has(module) && !available.has(module) && !inSdk.test(module) && !isGiven(module)) found.set(module, [...found.get(module) ?? [], { file, line: index + 1 }])
      })
    }
  }
  return [...found].map(([module, places]) => ({ module, places })).sort((a, b) => (a.module < b.module ? -1 : 1))
}

export function pinsIn(file: string) {
  try {
    return readPins(readFileSync(file, 'utf8'))
  } catch (error) {
    // Mostly because two branches changed it and nobody chose between them.
    throw new Error(`${relative(process.cwd(), file)} can’t be read: ${(error as Error).message}. Open the project in Xcode once, so that it writes the file again.`)
  }
}

export async function build(folder: string, options: BuildOptions = {}): Promise<{ out: string, check?: Check }> {
  if (!isSetUp()) throw new Error('The compiler or the browser frameworks this version needs aren’t installed yet. Run: mobile-on-web setup')
  const started = Date.now(), root = resolve(folder), fast = options.fast ?? false
  const config = readConfig(root, options.config)
  const report = inspect(root, options.target ?? config.target)
  const { target } = report
  const out = resolve(options.out ?? join(root, '..', `${basename(root)}-web`))
  checkOut(out, root)

  const id = createHash('sha256').update(root).update(target.name).digest('hex').slice(0, 8)
  const work = join(home().builds, `${target.name.replace(/\W+/g, '-')}-${id}`), pack = join(work, 'package')
  mkdirSync(pack, { recursive: true })
  const unlock = lock(work)
  try {
    const { swift } = home(), resolved = findResolved(report.xcodeproj, root), gone: Gone = new Map()
    const choose = async (inside: Wanted[][]) => resolved ? pinsIn(resolved) : choosePins(target.remotePackages, inside, join(work, 'versions'), swift)
    const modules = await modulesFor(report, config.overrides, swift, choose, gone)
    checkCode(report, config, modules, gone)
    return await make({ root, report, modules, config, work, pack, out, fast, started, chosen: !resolved, gone })
  } finally {
    unlock()
  }
}

/** What code can ask for with `#if canImport`, and then do without. Other uses stop the build. */
export const notThere = (gone: Gone) => [...gone].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, why]) => `\`${name}\` isn’t in the demo: ${why}. Code that asks for it with \`#if canImport\` is left out.`)

interface Making { root: string, report: Report, modules: Source[], config: Config, work: string, pack: string, out: string, fast: boolean, started: number, chosen: boolean, gone: Gone }

async function make({ root, report, modules, config, work, pack, out, fast, started, chosen, gone }: Making): Promise<{ out: string, check?: Check }> {
  const { target } = report, packages = packagesIn(modules), pods = packagesIn(modules, true)
  console.log(`Building ${target.name} (${count(report.swiftFiles.length)}${packages.length ? `, and ${packages.length} package${packages.length > 1 ? 's' : ''} from the web` : ''}${pods.length ? `, and ${pods.length} pod${pods.length > 1 ? 's' : ''}` : ''}). The first build of an app takes a while.`)
  const product = modules.find(module => module.isApp)!.name
  const { info, problem } = await infoFor(report.base, target)
  const { bundles: texts, problems } = await textsOf(report.base, target, modules, info), { languages, development } = texts[0]!
  if (config.language) {
    const language = languages.find(one => sameLanguage(one, config.language!))
    if (!language) throw new Error(`The app isn’t in ${config.language}, which mobile-on-web.json has as its "language". It is in: ${languages.join(', ')}`)
    config = { ...config, language }
  }
  const compiled = await compile(pack, product, fast, writePackage(pack, modules))

  // Put together next to the last build and swapped in whole, so a failure leaves that one alone.
  const next = join(work, 'next'), site = join(next, 'site'), app = join(site, 'app')
  rmSync(next, { recursive: true, force: true })
  mkdirSync(app, { recursive: true })
  for (const file of [`${product}.wasm`, 'instantiate.js', 'runtime.js', 'platforms/browser.js']) cpSync(join(compiled, file), join(app, file))
  const wasi = dirname(require.resolve('@bjorn3/browser_wasi_shim'))
  for (const file of readdirSync(wasi).filter(file => file.endsWith('.js'))) cpSync(join(wasi, file), join(app, 'wasi', file))
  const browser = join(app, 'platforms/browser.js'), code = readFileSync(browser, 'utf8')
  const local = code.replace(/'https:\/\/cdn\.jsdelivr\.net\/npm\/@bjorn3\/browser_wasi_shim@[^']+'/, "'../wasi/index.js'")
  if (local === code) throw new Error('The packaging plugin changed: it no longer loads browser_wasi_shim from where it did')
  writeFileSync(browser, local)
  const { sounds, lost } = await addResources(report, modules, work, join(app, 'assets'), fast, info, texts)
  const name = config.name ?? nameIn(texts[0]!, config.language) ?? (target.settings.INFOPLIST_KEY_CFBundleDisplayName?.match(/^[^$]+$/)?.[0] || target.name)
  const bytes = writePage(site, name, product, config, sounds, usesRounded(codeOf(modules)))
  writeFileSync(join(site, 'NOTICES.txt'), notices(home().frameworks, join(pack, '.build/checkouts'), dirname(wasi), packages, pods))
  writeFileSync(join(next, 'embed.html'), readFileSync(new URL('embed.html', shell), 'utf8').replaceAll('{{name}}', () => escape(name)))

  const chrome = findChrome()
  let check: Check | undefined, unchecked: string | undefined
  if (chrome) {
    const { url, server } = await serve(site)
    try {
      // Without its live servers: the same result each time, and nothing is ordered or deleted there.
      check = await tryOut(chrome, `${url}app.html${config.live.length ? '?live=0' : ''}`, join(next, 'preview.png'))
      // The port is another one each time.
      check.errors = check.errors.map(text => text.replaceAll(url, ''))
      check.warnings = check.warnings.map(text => text.replaceAll(url, 'https://your-site/'))
    } catch (error) {
      // The demo itself is done, so a Chrome that doesn't work shouldn't cost it.
      unchecked = (error as Error).message
    } finally {
      server.close()
    }
  }
  // Some only have another one under a second name.
  const replaced = modules.filter(module => module.isPretended && !['CocoaLumberjackSwift', 'CoreActionSheetPicker', 'Firebase'].includes(module.name)).map(module => module.name)
  writeFileSync(join(next, 'REPORT.md'), reportFor({
    name, report, config, bytes, packages, pods, chosen, lost: [...notThere(gone), ...lost, ...problem ? [problem] : [], ...problems, ...modules.flatMap(module => module.lost ?? [])], cut: cutIn(pack), wasm: readFileSync(join(app, `${product}.wasm`)), fast, check,
    languages, development,
    unchecked: unchecked?.split('\n')[0]!.replace(/:$/, ''),
    simulated: [...new Set([...simulatedFor(modules), ...replaced.filter(one => !working.has(one))])].sort(),
    rewritten: replaced.filter(one => working.has(one)).sort(),
  }))
  checkOut(out, root) // Again, because a build is long enough to put something there.
  swapIn(next, out)
  rmSync(next, { recursive: true })

  const minutes = (Date.now() - started) / 60_000
  console.log(`Done in ${minutes < 1 ? `${Math.round(minutes * 60)} seconds` : `${minutes.toFixed(1)} minutes`}: ${relative(process.cwd(), out) || out}`)
  if (unchecked) console.log(`The demo couldn’t be opened in Chrome to check it, so try it yourself first. ${unchecked}`)
  else if (!check) console.log('Chrome wasn’t found, so the demo hasn’t been opened yet. Try it yourself first.')
  else if (check.state !== 'ready') console.log(`The demo was opened in Chrome and ${check.state === 'failed' ? 'crashed' : 'didn’t finish loading, or stopped responding'}:\n${check.errors.map(line => `  ${line}`).join('\n')}`)
  else console.log(`The demo opens in Chrome${check.errors.length ? `, with ${check.errors.length} error message${check.errors.length > 1 ? 's' : ''} (see REPORT.md)` : ''}.`)
  if (config.live.length) console.log(`It talks to: ${config.live.map(one => one.host).join(', ')}`)
  if (report.secrets.length) console.log(describeSecrets(report.secrets).join('\n'))
  return { out, check }
}
