import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, delimiter, dirname, extname, join, relative, resolve } from 'node:path'
import { findChrome, tryOut, type Check } from './chrome.ts'
import { type Config, readConfig } from './config.ts'
import { explain } from './diagnostics.ts'
import { modulesFor, type Source } from './generate/modules.ts'
import { manifest, traitsFor } from './generate/package.ts'
import { asOnPhone } from './generate/source.ts'
import { home } from './home.ts'
import { describePlaces, inspect, type Report } from './inspect.ts'
import { serve } from './preview.ts'
import { notices, reportFor } from './report.ts'
import { CommandError, run } from './run.ts'
import { simulated } from './runtime.ts'
import { isSetUp } from './setup.ts'
import { readSound, type Sound, soundKinds } from './sound/files.ts'
import { blank } from './swift.ts'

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

function writePackage(folder: string, modules: Source[]) {
  const { frameworks } = home()
  const files = new Map<string, string | Uint8Array>()
  for (const module of modules) for (const [name, content] of module.files) {
    files.set(join(module.name, name), typeof content === 'string' && name.endsWith('.swift') ? asOnPhone(content) : content)
  }
  sync(join(folder, 'Sources'), files)
  const pins = readFileSync(join(frameworks, 'Package.resolved'), 'utf8')
  const javaScriptKit = JSON.parse(pins).pins.find((pin: { identity: string }) => pin.identity === 'javascriptkit').state.version
  const swift = modules.flatMap(module => [...module.files.values()]).filter(content => typeof content === 'string').map(blank)
  const text = manifest(modules, { frameworks, enabled: traitsFor(swift), javaScriptKit })
  const path = join(folder, 'Package.swift')
  if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
    writeFileSync(path, text)
    // The versions swiftui-web is tested with.
    writeFileSync(join(folder, 'Package.resolved'), pins)
  }
}

/** Compiles the package. Returns the folder with the page's files. */
async function compile(folder: string, product: string, fast: boolean): Promise<string> {
  const { swift, sdks, sdkName } = home()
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
  const args = ['package', '--swift-sdks-path', sdks, '--swift-sdk', sdkName, ...(fast ? [] : release),
    'js', '--product', product, '--use-cdn', '--debug-info-format', 'none']
  let output = ''
  try {
    output = await run(swift, args, {
      cwd: folder, onLine: progress,
      env: { NO_COLOR: '1', PATH: [dirname(swift), optimizer, process.env.PATH].join(delimiter) },
    })
  } catch (error) {
    if (!(error instanceof CommandError)) throw error
    output = error.output
    throw new Error(explain(error.output))
  } finally {
    if (isTerminal) process.stdout.write('\r\u001b[K')
    writeFileSync(join(folder, '../build.log'), output)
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
    if (byTool.has(extname(path))) cpSync(from, join(staged, path.replaceAll('../', '_up/')), { recursive: true })
    // Xcode puts loose files at the top of the app, whatever folder they were in.
    if (!['.xcassets', '.xcstrings'].includes(extname(path))) cpSync(from, join(out, basename(path)), { recursive: true })
  }
  for (const module of modules) for (const name of module.files.keys()) {
    if (name.includes('.xcassets/') || name.endsWith('.xcstrings')) cpSync(join(work, 'package/Sources', module.name, name), join(staged, module.name, name))
  }
  const products = join(work, 'package/.build/out/Products', `${fast ? 'Debug' : 'Release'}-webassembly-wasm32`)
  for (const name of readdirSync(products).filter(name => /^Demo_.+\.bundle$/.test(name))) {
    cpSync(join(products, name), out, { recursive: true, filter: from => !/\.(xcassets|xcstrings)$|\/Info\.plist$/.test(from) })
  }
  await run('python3', ['-I', join(frameworks, 'scripts/assets.py'), staged, '--js', join(out, 'manifest.js'), '--out', out])
  cpSync(join(frameworks, 'Fixtures/Goldens/symbol/metrics-full.txt'), join(out, 'symbol-metrics.txt'))
  // Apple's licence doesn't allow publishing its fonts.
  await run('python3', ['-I', join(frameworks, 'scripts/check-fonts.py'), '--remove', out])
  return addSounds(out)
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

function writePage(site: string, name: string, product: string, config: Config, sounds: Record<string, Sound>) {
  const app = join(site, 'app')
  const wasm = readFileSync(join(app, `${product}.wasm`))
  const requests = config.requests.map(({ url, method, status, file }, index) => {
    const saved = `requests/${index + 1}${extname(file)}`
    cpSync(file, join(app, saved))
    return { url, method, status, file: `app/${saved}` }
  })
  const scripts = ['demo.js', 'sound.js'].map(file => readFileSync(new URL(file, shell)))
  writeFileSync(join(app, 'demo.js'), scripts[0]!)
  writeFileSync(join(app, 'sound.js'), scripts[1]!)
  const setup = JSON.stringify({ launch: config.arguments, requests, sounds }).replaceAll('<', '\\u003c')
  const values: Record<string, string> = {
    name: escape(name), wasm: `${product}.wasm`, bytes: String(wasm.length), setup,
    version: createHash('sha256').update(wasm).update(Buffer.concat(scripts)).digest('hex').slice(0, 12),
  }
  for (const page of ['index.html', 'app.html']) {
    writeFileSync(join(site, page), readFileSync(new URL(page, shell), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key]!))
  }
  return wasm.length
}

export async function build(folder: string, options: BuildOptions = {}): Promise<{ out: string, check?: Check }> {
  if (!isSetUp()) throw new Error('The compiler isn’t installed yet. Run: mobile-on-web setup')
  const started = Date.now(), root = resolve(folder), fast = options.fast ?? false
  const config = readConfig(root, options.config)
  const report = inspect(root, options.target ?? config.target)
  const { target } = report

  const replaced = new Set([...config.overrides.keys()].map(path => join(path)))
  const missing = report.missing.map(one => ({ ...one, places: one.places.filter(place => !replaced.has(place.file)) })).filter(one => one.places.length)
  if (missing.length) {
    throw new Error(['The app uses frameworks with no browser version yet:',
      ...missing.flatMap(one => [`  ${one.module}`, ...describePlaces(one.places)])].join('\n'))
  }
  if (report.otherLanguages.length) {
    throw new Error(['Only Swift can be built yet. The app also has:', ...report.otherLanguages.slice(0, 10).map(file => `  ${file}`)].join('\n'))
  }
  const out = resolve(options.out ?? join(root, '..', `${basename(root)}-web`))
  if (existsSync(out) && readdirSync(out).length && !existsSync(join(out, 'REPORT.md'))) {
    throw new Error(`${out} already exists and isn’t a demo. Choose another folder with --out.`)
  }

  const id = createHash('sha256').update(root).update(target.name).digest('hex').slice(0, 8)
  const work = join(home().builds, `${target.name.replace(/\W+/g, '-')}-${id}`), pack = join(work, 'package')
  mkdirSync(pack, { recursive: true })
  console.log(`Building ${target.name} (${report.swiftFiles.length} Swift files). The first build of an app takes a while.`)
  const modules = await modulesFor(report, config.overrides, home().swift)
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
  const { sounds, silent } = await addResources(report, modules, work, join(app, 'assets'), fast)
  const name = config.name ?? (target.settings.INFOPLIST_KEY_CFBundleDisplayName?.match(/^[^$]+$/)?.[0] || target.name)
  const bytes = writePage(site, name, product, config, sounds)
  writeFileSync(join(site, 'NOTICES.txt'), notices(home().frameworks, join(pack, '.build/checkouts/JavaScriptKit'), dirname(wasi)))
  writeFileSync(join(next, 'embed.html'), readFileSync(new URL('embed.html', shell), 'utf8').replaceAll('{{name}}', escape(name)))

  const chrome = findChrome()
  let check: Check | undefined
  if (chrome) {
    const { url, server } = await serve(site)
    check = await tryOut(chrome, `${url}app.html`, join(next, 'preview.png')).finally(() => server.close())
    // The port is another one each time.
    check.errors = check.errors.map(text => text.replaceAll(url, ''))
  }
  writeFileSync(join(next, 'REPORT.md'), reportFor({
    name, report, config, bytes, silent, wasm: readFileSync(join(app, `${product}.wasm`)), fast, check,
    simulated: [...new Set(modules.flatMap(module => module.imports))].filter(one => simulated.has(one)).sort(),
  }))
  rmSync(out, { recursive: true, force: true })
  mkdirSync(dirname(out), { recursive: true })
  cpSync(next, out, { recursive: true })
  rmSync(next, { recursive: true })

  const minutes = (Date.now() - started) / 60_000
  console.log(`Done in ${minutes < 1 ? `${Math.round(minutes * 60)} seconds` : `${minutes.toFixed(1)} minutes`}: ${relative(process.cwd(), out) || out}`)
  if (!check) console.log('Chrome wasn’t found, so the demo hasn’t been opened yet. Try it yourself first.')
  else if (check.state !== 'ready') console.log(`The demo was opened in Chrome and ${check.state === 'failed' ? 'crashed' : 'didn’t finish loading'}:\n${check.errors.map(line => `  ${line}`).join('\n')}`)
  else console.log(`The demo opens in Chrome${check.errors.length ? `, with ${check.errors.length} error message${check.errors.length > 1 ? 's' : ''} (see REPORT.md)` : ''}.`)
  return { out, check }
}
