import { createHash } from 'node:crypto'
import { appendFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, delimiter, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { findChrome, tryOut, type Check } from './chrome.ts'
import { type Config, readConfig } from './config.ts'
import { checkOut, swapIn } from './demo.ts'
import { explain } from './diagnostics.ts'
import { modulesFor, placeOf, type Source } from './generate/modules.ts'
import { manifest, traitsFor, usesRounded } from './generate/package.ts'
import { asOnPhone } from './generate/source.ts'
import { overflowsIn, widen } from './generate/wide.ts'
import { home } from './home.ts'
import { describeMissing, inspect, type Report } from './inspect.ts'
import { serve } from './preview.ts'
import { count, notices, reportFor } from './report.ts'
import { CommandError, run } from './run.ts'
import { simulated } from './runtime.ts'
import { isSetUp } from './setup.ts'
import { readSound, type Sound, soundKinds } from './sound/files.ts'
import { blank } from './swift.ts'
import { infoFor } from './xcode/info.ts'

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

/** Widens what the compiler said is too big for an `Int`. False when there was nothing to do. */
function widenIn(folder: string, output: string): boolean {
  const done = readWidened(folder)
  let changed = false
  for (const [name, places] of overflowsIn(output)) {
    const file = join(folder, 'Sources', name)
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8'), result = widen(text, places)
    if (!result) continue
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

function writePackage(folder: string, modules: Source[]) {
  const { frameworks } = home()
  const files = new Map<string, string | Uint8Array>()
  for (const module of modules) for (const [name, content] of module.files) {
    files.set(join(module.name, name), typeof content === 'string' && name.endsWith('.swift') ? asOnPhone(content) : content)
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
}

/** Compiles the package. Returns the folder with the page's files. */
async function compile(folder: string, product: string, fast: boolean): Promise<string> {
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
      // A widened calculation isn't too big again, so this ends.
      if (!widenIn(folder, output)) throw new Error(explain(output))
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
  for (const name of readdirSync(folder).sort()) {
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
const copy = (from: string, to: string) => cpSync(realpathSync(from), to, { recursive: true, dereference: true, filter: path => existsSync(path) })

/** Puts pictures, colors, fonts, texts and loose files where the browser frameworks look for them. */
async function addResources(report: Report, modules: Source[], work: string, out: string, fast: boolean) {
  const { frameworks } = home()
  const staged = join(work, 'resources')
  rmSync(staged, { recursive: true, force: true })
  mkdirSync(staged, { recursive: true })
  mkdirSync(out, { recursive: true })
  const byTool = new Set(['.xcassets', '.ttf', '.otf', '.ttc', '.xcstrings', '.strings', '.stringsdict', '.lproj'])
  for (const path of report.target.resources) {
    const from = join(report.base, path)
    if (byTool.has(extname(path))) copy(from, join(staged, path.replaceAll('../', '_up/')))
    // Xcode puts loose files at the top of the app, whatever folder they were in.
    if (!['.xcassets', '.xcstrings'].includes(extname(path))) copy(from, join(out, basename(path)))
  }
  for (const module of modules) for (const name of module.files.keys()) {
    if (name.includes('.xcassets/') || name.endsWith('.xcstrings')) cpSync(join(work, 'package/Sources', module.name, name), join(staged, module.name, name))
  }
  const products = join(work, 'package/.build/out/Products', `${fast ? 'Debug' : 'Release'}-webassembly-wasm32`)
  for (const name of readdirSync(products).filter(name => /^Demo_.+\.bundle$/.test(name))) {
    cpSync(join(products, name), out, { recursive: true, filter: from => !/\.(xcassets|xcstrings)$|\/Info\.plist$/.test(from) })
  }
  const lost = leftOut(await run('python3', ['-I', join(frameworks, 'scripts/assets.py'), staged, '--js', join(out, 'manifest.js'), '--out', out]))
  cpSync(join(frameworks, 'Fixtures/Goldens/symbol/metrics-full.txt'), join(out, 'symbol-metrics.txt'))
  // Apple's licence doesn't allow publishing its fonts.
  await run('python3', ['-I', join(frameworks, 'scripts/check-fonts.py'), '--remove', out])
  const { sounds, silent } = addSounds(out)
  const { info, problem } = await infoFor(report.base, report.target)
  // A page can't look around in a folder, so the app gets a list.
  const files = readdirSync(out, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => relative(out, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter(name => !/\.xcassets\/|^(?:manifest\.js|symbol-metrics\.txt)$/.test(name)).sort()
  appendFileSync(join(out, 'manifest.js'), `Object.assign(window.__swiftuiwebAssets, ${JSON.stringify({ files, info })})\n`)
  return { sounds, lost: [...lost, ...silent, ...problem ? [problem] : []] }
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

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
  const setup = JSON.stringify({ launch: config.arguments, requests, sounds, rounded }).replaceAll('<', '\\u003c')
  const values: Record<string, string> = {
    name: escape(name), wasm: `${product}.wasm`, bytes: String(wasm.length), setup,
    version: versionOf(app),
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
export function checkCode(report: Report, { overrides }: Config, modules?: Source[]) {
  const changed = new Map([...overrides].map(([path, file]) => [join(path), file]))
  // Resources are in there as bytes.
  const files = modules && new Set(modules.flatMap(module => [...module.files].filter(([, content]) => typeof content === 'string').map(([place]) => place)))
  const isBuilt = (file: string) => !files || files.has(placeOf(resolve(report.root, file), report.base))
  const missing = report.missing.filter(one => !modules?.some(module => module.name === one.module))
    .map(one => ({ ...one, places: one.places.filter(place => !changed.has(place.file) && isBuilt(place.file)) })).filter(one => one.places.length)
  if (missing.length) throw new Error(describeMissing(missing, 'The app uses frameworks with no browser version yet:').join('\n'))
  const other = report.otherLanguages.filter(file => changed.get(file) !== null && isBuilt(file))
  if (other.length) {
    throw new Error(['Only Swift can be built yet. The app also has:', ...other.slice(0, 10).map(file => `  ${file}`), ...(other.length > 10 ? [`  and ${other.length - 10} more`] : []),
      'What the app can do without can be left out with null, under "overrides" in mobile-on-web.json.'].join('\n'))
  }
}

export async function build(folder: string, options: BuildOptions = {}): Promise<{ out: string, check?: Check }> {
  if (!isSetUp()) throw new Error('The compiler or the browser frameworks this version needs aren’t installed yet. Run: mobile-on-web setup')
  const started = Date.now(), root = resolve(folder), fast = options.fast ?? false
  const config = readConfig(root, options.config)
  const report = inspect(root, options.target ?? config.target)
  const { target } = report
  const modules = await modulesFor(report, config.overrides, home().swift)
  checkCode(report, config, modules)
  const out = resolve(options.out ?? join(root, '..', `${basename(root)}-web`))
  checkOut(out, root)

  const id = createHash('sha256').update(root).update(target.name).digest('hex').slice(0, 8)
  const work = join(home().builds, `${target.name.replace(/\W+/g, '-')}-${id}`), pack = join(work, 'package')
  mkdirSync(pack, { recursive: true })
  const unlock = lock(work)
  try {
    return await make({ root, report, modules, config, work, pack, out, fast, started })
  } finally {
    unlock()
  }
}

interface Making { root: string, report: Report, modules: Source[], config: Config, work: string, pack: string, out: string, fast: boolean, started: number }

async function make({ root, report, modules, config, work, pack, out, fast, started }: Making): Promise<{ out: string, check?: Check }> {
  const { target } = report
  console.log(`Building ${target.name} (${count(report.swiftFiles.length)}). The first build of an app takes a while.`)
  const product = modules.find(module => module.isApp)!.name
  writePackage(pack, modules)
  const compiled = await compile(pack, product, fast)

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
  const { sounds, lost } = await addResources(report, modules, work, join(app, 'assets'), fast)
  const name = config.name ?? (target.settings.INFOPLIST_KEY_CFBundleDisplayName?.match(/^[^$]+$/)?.[0] || target.name)
  const bytes = writePage(site, name, product, config, sounds, usesRounded(codeOf(modules)))
  writeFileSync(join(site, 'NOTICES.txt'), notices(home().frameworks, join(pack, '.build/checkouts'), dirname(wasi)))
  writeFileSync(join(next, 'embed.html'), readFileSync(new URL('embed.html', shell), 'utf8').replaceAll('{{name}}', () => escape(name)))

  const chrome = findChrome()
  let check: Check | undefined, unchecked: string | undefined
  if (chrome) {
    const { url, server } = await serve(site)
    try {
      check = await tryOut(chrome, `${url}app.html`, join(next, 'preview.png'))
      // The port is another one each time.
      check.errors = check.errors.map(text => text.replaceAll(url, ''))
    } catch (error) {
      // The demo itself is done, so a Chrome that doesn't work shouldn't cost it.
      unchecked = (error as Error).message
    } finally {
      server.close()
    }
  }
  writeFileSync(join(next, 'REPORT.md'), reportFor({
    name, report, config, bytes, lost, cut: cutIn(pack), wasm: readFileSync(join(app, `${product}.wasm`)), fast, check,
    unchecked: unchecked?.split('\n')[0]!.replace(/:$/, ''),
    simulated: [...new Set(modules.flatMap(module => module.imports))].filter(one => simulated.has(one)).sort(),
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
  return { out, check }
}
