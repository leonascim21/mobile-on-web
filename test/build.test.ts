// Everything a build does around the compiler, which is replaced by one that only leaves its files. See build.slow.ts for real ones.
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { build, lock, withVersion } from '../src/build.ts'
import { findChrome, tryOut } from '../src/chrome.ts'
import { checkOut, swapIn } from '../src/demo.ts'
import { home } from '../src/home.ts'
import { serve } from '../src/preview.ts'
import { CommandError, run, type RunOptions } from '../src/run.ts'

vi.mock('../src/run.ts', async original => ({ ...await original<object>(), run: vi.fn() }))
vi.mock('node:fs', async original => {
  const real = await original<typeof import('node:fs')>()
  return { ...real, cpSync: vi.fn(real.cpSync), mkdirSync: vi.fn(real.mkdirSync), renameSync: vi.fn(real.renameSync) }
})

const root = new URL('..', import.meta.url).pathname
let folder: string, app: string
const write = (path: string, text: string | Uint8Array = '') => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), text)
  return join(folder, path)
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  app = join(folder, 'App')
  cpSync(join(root, 'fixtures/WebParts'), app, { recursive: true })
  vi.stubEnv('MOBILE_ON_WEB_HOME', join(folder, 'home'))
  vi.stubEnv('CHROME_PATH', '/bin/false')
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const { frameworks, toolchain, sdk } = home()
  for (const path of [toolchain, sdk, join(frameworks, 'Fixtures/Goldens/symbol')]) mkdirSync(path, { recursive: true })
  writeFileSync(join(frameworks, 'Package.resolved'), JSON.stringify({ pins: [{ identity: 'javascriptkit', state: { version: '1.0.0' } }] }))
  for (const file of ['NOTICE', 'LICENSE', 'Fixtures/Goldens/symbol/metrics-full.txt']) writeFileSync(join(frameworks, file), file)
  vi.mocked(run).mockImplementation(async (command: string, args: string[], { cwd = '' }: RunOptions = {}) => {
    if (command === 'python3') {
      if (args.includes('--js')) writeFileSync(args[args.indexOf('--js') + 1]!, '')
      return ''
    }
    const files = {
      'plugins/PackageToJS/outputs/Package/Parts.wasm': 'wasm', 'plugins/PackageToJS/outputs/Package/runtime.js': 'export class SwiftRuntime {}\n',
      'plugins/PackageToJS/outputs/Package/instantiate.js': 'import { SwiftRuntime } from "./runtime.js";\n',
      'plugins/PackageToJS/outputs/Package/platforms/browser.js': 'import { MODULE_PATH } from "../instantiate.js"\nimport { WASI } from \'https://cdn.jsdelivr.net/npm/@bjorn3/browser_wasi_shim@0.4.1/+esm\';\n',
      'checkouts/JavaScriptKit/LICENSE': '', 'checkouts/swift-syntax/LICENSE.txt': '', 'out/Products/Release-webassembly-wasm32/none': '',
    }
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(dirname(join(cwd, '.build', name)), { recursive: true })
      writeFileSync(join(cwd, '.build', name), content)
    }
    return ''
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true })
})

test('copies what links point to, and leaves the originals alone', async () => {
  const sound = readFileSync(join(root, 'fixtures/sounds/pcm.caf')), original = write('shared/pcm.caf', sound)
  symlinkSync(original, join(app, 'Parts/chime.caf'))
  // Two of the same name end up in one place, as they do without links.
  mkdirSync(join(app, 'Parts/Again'))
  symlinkSync(original, join(app, 'Parts/Again/chime.caf'))
  symlinkSync('../../shared/pcm.caf', join(app, 'Page/chime.caf'))
  symlinkSync(dirname(original), join(app, 'Page/more'))
  symlinkSync('nowhere', join(app, 'Page/broken'))
  const { out } = await build(app)
  expect(readFileSync(original).equals(sound)).toBe(true)
  const assets = join(out, 'site/app/assets')
  expect(readFileSync(join(assets, 'chime.caf')).subarray(0, 4).toString()).toBe('fLaC')
  expect(readFileSync(join(assets, 'Page/chime.caf')).equals(sound)).toBe(true)
  expect(readdirSync(out, { recursive: true, withFileTypes: true }).filter(entry => entry.isSymbolicLink())).toEqual([])
  expect(readFileSync(join(assets, 'manifest.js'), 'utf8')).toContain('"files":["Page/chime.caf","Page/more/pcm.caf","Page/room.html"')
})

test('keeps the languages of an app apart, and starts in the one it is told to', async () => {
  const sound = readFileSync(join(root, 'fixtures/sounds/pcm.caf'))
  write('App/Parts/de.lproj/Localizable.strings', '"hello" = "Hallo";')
  write('App/Parts/de.lproj/InfoPlist.strings', '"CFBundleDisplayName" = "Teile & mehr";')
  write('App/Parts/de.lproj/welcome.txt', 'Willkommen')
  write('App/Parts/de.lproj/chime.caf', sound)
  write('App/Parts/en.lproj/Localizable.strings', '"hello" = "Hello";')
  write('App/Parts/Bad.strings', '"hello"')
  write('App/Parts/More.xcstrings', JSON.stringify({ sourceLanguage: 'en', strings: { bye: { localizations: { 'pt-BR': { stringUnit: { state: 'translated', value: 'Tchau' } } } } } }))
  const { out } = await build(app), assets = join(out, 'site/app/assets')
  const read = (path: string) => readFileSync(join(out, path), 'utf8')
  const manifest = JSON.parse(/^Object\.assign\(window\.__swiftuiwebAssets, (.*)\)$/m.exec(read('site/app/assets/manifest.js'))![1]!)
  expect(manifest).toMatchObject({ localizations: ['de', 'en', 'pt-BR'], sourceLanguage: 'en', texts: { development: 'en', bundles: { '': ['de', 'en', 'pt-BR'] }, developments: {} } })
  expect(manifest.files).toEqual(['Page/room.html', 'Page/room.js', 'Page/shelf/books.js', 'Page/shelf/count.js', 'Page/shelf/shelf.css', 'Page/shelf/shelf.html', 'Page/shelf/shelf.js', 'Page/shelf/shelf.svg', 'de.lproj/InfoPlist.strings', 'de.lproj/Localizable.strings', 'de.lproj/chime.caf', 'de.lproj/welcome.txt',
    'en.lproj/Localizable.strings', 'en.lproj/welcome.txt', 'pt-BR.lproj/More.strings', 'quotes.json'])
  expect(Object.keys(manifest.texts.files)).toEqual(['de', 'en', 'pt-BR'])
  const texts = (language: string) => JSON.parse(readFileSync(join(assets, manifest.texts.files[language]), 'utf8'))['']
  expect([texts('de').Localizable, texts('en'), texts('pt-BR')]).toEqual([{ hello: 'Hallo' }, { Localizable: { hello: 'Hello' }, More: {} }, { More: { bye: 'Tchau' } }])
  expect(readFileSync(join(assets, 'de.lproj/chime.caf')).subarray(0, 4).toString()).toBe('fLaC')
  expect(read('site/app.html')).toContain('"de.lproj/chime.caf":{"rate"')
  const report = read('REPORT.md')
  expect(report).toContain('- The texts of `Parts/Bad.strings` are missing: line 1 has no ; after a text.\n')
  expect(report).toContain('The app is in de, en, pt-BR. The demo shows the one the visitor’s browser prefers, or else en. Add `?lang=de` to the address to see another one.')

  write('App/mobile-on-web.json', JSON.stringify({ language: 'DE' }))
  await build(app)
  expect(read('site/app.html')).toContain('"language":"de"')
  expect(read('site/app.html')).toContain('<title>Teile &amp; mehr</title>')
  expect(read('REPORT.md')).toContain('The demo shows de, as mobile-on-web.json says. Add `?lang=en`')
  write('App/mobile-on-web.json', JSON.stringify({ language: 'fr' }))
  await expect(build(app)).rejects.toThrow('The app isn’t in fr, which mobile-on-web.json has as its "language". It is in: de, en, pt-BR')
})

test('a Chrome that doesn’t start costs the picture, not the demo', async () => {
  for (const [path, why] of [['/bin/false', 'Chrome didn’t start:'], [join(folder, 'no-chrome'), 'ENOENT']]) {
    vi.stubEnv('CHROME_PATH', path)
    const { out, check } = await build(app)
    expect(check).toBeUndefined()
    expect(existsSync(join(out, 'site/app.html'))).toBe(true)
    expect(readFileSync(join(out, 'REPORT.md'), 'utf8')).toContain('Not checked, because opening it in Chrome didn’t work (Chrome didn’t start).')
    expect(vi.mocked(console.log).mock.lastCall![0]).toContain(why)
  }
})

test('puts any name in embed.html as it is', async () => {
  write('App/mobile-on-web.json', JSON.stringify({ name: 'Cash $$ & $& Now' }))
  const { out } = await build(app)
  expect(readFileSync(join(out, 'embed.html'), 'utf8')).toContain('<title>Cash $$ &amp; $&amp; Now: how to embed it</title>')
})

test('every script a demo loads has the build’s version in its address', async () => {
  const { out } = await build(app), site = join(out, 'site/app')
  const version = /app\/demo\.js\?v=(\w{12})/.exec(readFileSync(join(out, 'site/app.html'), 'utf8'))![1]
  const imported = ['instantiate.js', 'platforms/browser.js', 'wasi/index.js', 'wasi/wasi.js'].flatMap(name =>
    [...readFileSync(join(site, name), 'utf8').matchAll(/\b(?:from|import)\s*["']([^"']+)["']/g)].map(([, path]) => path!))
  expect(imported).toEqual(expect.arrayContaining([`./runtime.js?v=${version}`, `../instantiate.js?v=${version}`, `../wasi/index.js?v=${version}`, `./wasi_defs.js?v=${version}`]))
  expect(imported.filter(path => !path.endsWith(`?v=${version}`))).toEqual([])
  expect(withVersion('import"./a.js";export*from\'../b.js\'\n/** @type {import(\'./c.d.ts\').C} */ import d from "d"', '1'))
    .toBe('import"./a.js?v=1";export*from\'../b.js?v=1\'\n/** @type {import(\'./c.d.ts\').C} */ import d from "d"')
})

test('a demo has the fonts, and says whether it needs the rounded one', async () => {
  const setup = (out: string) => /const setup = (.*)/.exec(readFileSync(join(out, 'site/app.html'), 'utf8'))![1]
  const { out } = await build(app), fonts = readdirSync(join(out, 'site/app/fonts'))
  expect(setup(out)).toContain('"rounded":false')
  // All that shell/fonts.js can ask for.
  const asked = readFileSync(join(out, 'site/app/fonts.js'), 'utf8').match(/[\w-]+\.woff2/g)!
  expect(fonts).toEqual([...new Set(asked)].sort())
  expect(fonts.reduce((sum, name) => sum + statSync(join(out, 'site/app/fonts', name)).size, 0)).toBeLessThan(150_000)
  write('App/Parts/Title.swift', 'import SwiftUI\nlet title = Font.system(.title, design: .rounded)\n')
  expect(setup((await build(app)).out)).toContain('"rounded":true')
})

test('builds one app only once at a time', async () => {
  await build(app)
  const work = join(home().builds, readdirSync(home().builds)[0]!), file = join(work, 'lock')
  expect(existsSync(file)).toBe(false)
  const other = spawn('sleep', ['60'])
  writeFileSync(file, String(other.pid))
  await expect(build(app)).rejects.toThrow('Another build of this app is running')
  expect(readFileSync(file, 'utf8')).toBe(String(other.pid))
  other.kill()
  await new Promise(resolve => other.once('close', resolve))
  // That one is gone, so its lock no longer counts.
  const unlock = lock(work)
  expect(readFileSync(file, 'utf8')).toBe(String(process.pid))
  unlock()
  // A build that failed leaves none.
  vi.mocked(run).mockRejectedValueOnce(new Error('no compiler'))
  await expect(build(app)).rejects.toThrow('no compiler')
  await build(app)
})

test('repairs only files it wrote, whatever place the compiler names, and not for ever', async () => {
  const mine = write('own/Mine.swift', 'let big = 5000000000 * 2\n'), usual = vi.mocked(run).getMockImplementation()!
  let rounds = 0
  const saying = (place: (sources: string) => string) => vi.mocked(run).mockImplementation(async (command, args, options = {}) => {
    if (!args.includes('js')) return usual(command, args, options)
    if (++rounds > 20) throw new Error('this never ends')
    throw new CommandError('', `${place(join(options.cwd!, 'Sources'))}:1:11: error: arithmetic operation '5000000000 * 2' (on type 'Int') results in an overflow\n`)
  })
  saying(sources => `${sources}/Parts/${'../'.repeat(40)}${mine.slice(1)}`)
  await expect(build(app)).rejects.toThrow('Mine.swift:1:11')
  expect([readFileSync(mine, 'utf8'), rounds]).toEqual(['let big = 5000000000 * 2\n', 1])
  // One that the build wrote, and that is a link by now.
  write('App/Parts/Big.swift', 'let big = 5000000000 * 2\n')
  saying(sources => { rmSync(join(sources, 'Parts/Parts/Big.swift')); symlinkSync(mine, join(sources, 'Parts/Parts/Big.swift')); return `${sources}/Parts/Parts/Big.swift` })
  await expect(build(app)).rejects.toThrow('  Parts/Big.swift:1:11')
  expect(readFileSync(mine, 'utf8')).toBe('let big = 5000000000 * 2\n')
  // Always the same line, as code can have it with `#sourceLocation` or `#error`.
  rmSync(home().builds, { recursive: true })
  rounds = 0
  saying(sources => `${sources}/Parts/Parts/Big.swift`)
  await expect(build(app)).rejects.toThrow('  Parts/Big.swift:1:11')
  expect(rounds).toBe(6)
})

test('keeps the last demo when the new one can’t be put in place', async () => {
  const { out } = await build(app), next = join(folder, 'next'), other = join(folder, 'other')
  cpSync(out, next, { recursive: true })
  writeFileSync(join(next, 'site/app.html'), 'new')
  write('App-web/preview.png', 'old')
  const seen = () => readdirSync(out, { recursive: true, encoding: 'utf8' }).filter(name => statSync(join(out, name)).isFile()).map(name => [name, readFileSync(join(out, name), 'utf8')])
  const before = seen(), { ino } = statSync(out)
  const fail = (code: string) => { throw Object.assign(new Error(code), { code }) }
  for (const place of [out, other]) {
    vi.mocked(cpSync).mockImplementationOnce((_, to) => { mkdirSync(join(String(to), 'site'), { recursive: true }); fail('ENOSPC') })
    expect(() => swapIn(next, place)).toThrow('ENOSPC')
    const { renameSync: real } = await vi.importActual<typeof import('node:fs')>('node:fs')
    let left = 3
    vi.mocked(renameSync).mockImplementation((from, to) => left-- === 0 ? fail('EACCES') : real(from, to))
    expect(() => swapIn(next, place)).toThrow('EACCES')
    vi.mocked(renameSync).mockImplementation(real)
  }
  expect([seen(), existsSync(other)]).toEqual([before, false])
  // Nothing may be written there at all, so there isn't even a folder to take away again.
  vi.mocked(mkdirSync).mockImplementationOnce(() => fail('EROFS'))
  expect(() => swapIn(next, other)).toThrow('EROFS')

  // Part of a Docker image, so it can only be copied. The folder itself is never moved, so it can be a disk of its own.
  vi.mocked(renameSync).mockImplementationOnce(() => fail('EXDEV'))
  swapIn(next, out)
  expect([statSync(out).ino, readFileSync(join(out, 'site/app.html'), 'utf8'), readdirSync(out)]).toEqual([ino, 'new', ['.mobile-on-web', 'REPORT.md', 'embed.html', 'site']])
})

test('builds over what a stopped build left, and over nothing of the user’s', async () => {
  const { out } = await build(app), kept = write('mine.txt', 'mine')
  // Stopped halfway: one part is still the old one, and the others are waiting.
  mkdirSync(join(out, '.mobile-on-web-new/old'), { recursive: true })
  for (const name of ['.mobile-on-web', 'REPORT.md', 'site']) rmSync(join(out, name), { recursive: true })
  symlinkSync(folder, join(out, '.mobile-on-web-new/new'))
  await build(app)
  expect(readdirSync(out)).toEqual(['.mobile-on-web', 'REPORT.md', 'embed.html', 'site'])
  expect(readFileSync(kept, 'utf8')).toBe('mine')

  for (const name of ['site/app/my-analytics.js', 'site/app/assets/extra.png']) {
    writeFileSync(join(out, name), 'mine')
    await expect(build(app)).rejects.toThrow(`also has ${name}, which a build would delete`)
    rmSync(join(out, name))
  }
  symlinkSync(folder, join(out, 'site/app/link'))
  expect(() => checkOut(out, app)).toThrow('also has site/app/link')
  // Not rmSync, which some versions of Node 23 refuse for a link to a folder.
  unlinkSync(join(out, 'site/app/link'))
  // A demo from before there was a list.
  rmSync(join(out, '.mobile-on-web'))
  await build(app)
  expect(lstatSync(join(out, '.mobile-on-web')).isFile()).toBe(true)
})

test('keeps the Swift package manager’s files with the rest, unless it has mirrors to follow', async () => {
  vi.stubEnv('HOME', folder)
  await build(app)
  const args = vi.mocked(run).mock.calls.map(([, args]) => args).find(args => args[0] === 'package')!
  for (const option of ['--cache-path', '--config-path', '--security-path']) expect(args[args.indexOf(option) + 1]).toContain(join(folder, 'home/swiftpm'))
  write('.swiftpm/configuration/mirrors.json', '{}')
  expect(home().packageOptions).not.toContain('--config-path')
})

const chrome = process.env.CHROME_PATH ?? findChrome()
test.skipIf(!chrome)('stops a Chrome that a script starts', async () => {
  write('pages/index.html', '<script>document.documentElement.dataset.state = "ready"</script>')
  const script = write('chrome', `#!/bin/sh\n'${chrome}' "$@"\necho ended\n`)
  chmodSync(script, 0o755)
  vi.stubEnv('TMPDIR', folder)
  const { url, server } = await serve(join(folder, 'pages'))
  expect((await tryOut(script, url, join(folder, 'preview.png'))).state).toBe('ready')
  expect(execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' })).not.toContain(`--user-data-dir=${folder}`)
  server.close()
}, 30_000)

test.skipIf(!chrome)('stops waiting for a page that never answers, or that crashes', async () => {
  write('pages/busy.html', '<script>document.documentElement.dataset.state = "ready"; console.error("last words"); setTimeout(() => { for (;;); }, 300)</script>')
  write('pages/gone.html')
  vi.stubEnv('TMPDIR', folder)
  const { url, server } = await serve(join(folder, 'pages')), picture = join(folder, 'preview.png')
  const busy = await tryOut(chrome!, `${url}busy.html`, picture, 1000)
  expect([busy.state, existsSync(picture)]).toEqual(['timeout', false])
  expect(busy.errors).toContain('last words')

  server.on('request', () => setTimeout(() => {
    const processes = execFileSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' }).split('\n')
    for (const line of processes) if (line.includes('--type=renderer') && line.includes(folder)) process.kill(Number.parseInt(line), 'SIGKILL')
  }, 500))
  const gone = await tryOut(chrome!, `${url}gone.html`, picture, 20_000)
  expect([gone.state, existsSync(picture)]).toEqual(['failed', false])
  expect(gone.errors.at(-1)).toContain('The page crashed')
  server.close()
}, 60_000)
