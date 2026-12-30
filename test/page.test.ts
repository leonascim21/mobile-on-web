import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'
import { loadFonts } from '../shell/fonts.js'
import { installSound, stopSound } from '../shell/sound.js'

afterEach(() => vi.unstubAllGlobals())

const page = (name: string) => readFileSync(new URL(`../shell/${name}`, import.meta.url), 'utf8')
/** Runs a page's own script with enough of a browser around it. */
function runScript(name: string, browser: Record<string, unknown>): Promise<void> {
  const code = page(name).match(/<script(?: type="module")?>\n([^]*?)<\/script>/)![1]!
    .replace('{{setup}}', '{}').replace('{{bytes}}', '1').replaceAll('import(', 'load(')
  return new Function(...Object.keys(browser), `return (async () => {${code}})()`)(...Object.values(browser))
}
const wait = () => new Promise(resolve => setTimeout(resolve))

/** index.html in a window of some size. */
function openFrame(innerWidth: number, innerHeight: number, search = '') {
  const app = { dataset: {} as Record<string, string>, onload: () => {}, src: '', contentDocument: null as object | null }
  const phone = { dataset: {} as Record<string, string>, style: { zoom: '' as string | number } }, body = { className: '' }
  const resized: (() => void)[] = []
  const document = { body, documentElement: {}, querySelector: (what: string) => ({ '#phone': phone, iframe: app })[what] ?? {} }
  // Read again each time, as in a browser.
  vi.stubGlobal('innerWidth', innerWidth)
  vi.stubGlobal('innerHeight', innerHeight)
  void runScript('index.html', {
    document, location: { search }, addEventListener: () => {}, setInterval: () => {}, matchMedia: () => ({ matches: false }), MutationObserver: class { observe() {} },
    ResizeObserver: class { constructor(run: () => void) { resized.push(run) } observe(what: object) { expect(what).toBe(document.documentElement) } },
  })
  return { app, phone, body, resize: () => resized.forEach(run => run()) }
}

test('the phone is drawn where there is room for it, and never on a phone', () => {
  const offered = page('embed.html').match(/width="\d+" height="\d+"/g)!.map(size => size.match(/\d+/g)!.map(Number))
  expect(offered).toHaveLength(2)
  for (const [width, height] of offered) expect(openFrame(width!, height!).body.className).toBe('framed')
  for (const [width, height] of [[390, 844], [844, 390], [932, 430], [956, 440]]) expect(openFrame(width!, height!).body.className).toBe('')
  expect(openFrame(1440, 900, '?frame=0').body.className).toBe('')
})

test('the phone appears when the page gets its size late', () => {
  const { app, body, resize } = openFrame(0, 0)
  expect([body.className, app.dataset.safeArea]).toEqual(['', ''])
  vi.stubGlobal('innerWidth', 450)
  vi.stubGlobal('innerHeight', 910)
  resize()
  expect([body.className, app.dataset.safeArea]).toEqual(['framed', '62 0 34 0'])
})

test('leaves the bars away where the app can’t make room for them', () => {
  const { app, phone } = openFrame(450, 910)
  app.contentDocument = { querySelector: () => ({ dataset: { statusBar: 'dark' } }) }
  app.onload()
  expect(phone.dataset.bar).toBe('dark')
  app.contentDocument = null
  app.onload()
  expect(phone.dataset.bar).toBe('none')
  expect(page('index.html')).toContain('.framed #phone[data-bar=none] :is(#status, #home, #island) { display: none }')
})

/** app.html up to where the app runs, or until a file is missing. */
async function openApp(missing?: string) {
  const parts: Record<string, any> = Object.fromEntries(['#app', '#message', 'progress'].map(name => [name, { dataset: {} }]))
  const on: Record<string, (event: object) => void> = {}, root = { dataset: {} as Record<string, string> }
  const stopSound = vi.fn(), silence = vi.fn(), listen = (name: string, run: (event: object) => void) => { on[name] = run }
  const all = { install: () => ({ args: [], silence }), installSound: async () => {}, stopSound, loadFonts: () => async () => {}, defaultBrowserSetup: async () => ({}), instantiate: async () => on.swiftuiwebready!({}) }
  await runScript('app.html', {
    document: { documentElement: root, querySelector: (what: string) => parts[what], addEventListener: listen }, addEventListener: listen, frameElement: null,
    load: async (path: string) => { if (missing && path.includes(missing)) throw new TypeError('Failed to fetch'); return all },
    fetch: async () => new Response('app'), WebAssembly: { RuntimeError: WebAssembly.RuntimeError, compileStreaming: async () => ({}) }, console: { error() {} },
  })
  return { state: () => root.dataset.state, message: () => parts['#message'].textContent, on, stopSound, silence }
}

test.each(['demo.js', 'sound.js', 'fonts.js', 'instantiate.js', 'browser.js'])('says so when %s doesn’t load', async name => {
  const { state, message } = await openApp(name)
  expect([state(), message()]).toEqual(['failed', 'The demo couldn’t start.'])
})

const recursion = () => { try { const run = (): number => run() + 1; run() } catch (error) { return error as Error } }
test.each([
  ['a crash', new WebAssembly.RuntimeError('unreachable'), true], ['endless recursion', recursion(), true],
  ['endless recursion in Firefox', Object.assign(new Error('too much recursion'), { name: 'InternalError' }), true],
  ['another error', new RangeError('Invalid time value'), false], ['no error', undefined, false],
])('stops the demo and its sound after %s', async (_, error, stops) => {
  for (const [name, event] of [['error', { error }], ['unhandledrejection', { reason: error }]] as const) {
    const { state, message, on, stopSound, silence } = await openApp()
    expect(state()).toBe('ready')
    on[name]!(event)
    expect([state(), message()]).toEqual(stops ? ['failed', 'The demo stopped.'] : ['ready', undefined])
    for (const one of [stopSound, silence]) expect(one).toHaveBeenCalledTimes(stops ? 1 : 0)
  }
})

test('the loading screen is gone for screen readers too', () => {
  expect(page('app.html')).toMatch(/\[data-state=ready\] #cover \{[^}]*visibility: hidden/)
})

/** A browser with these fonts, whose downloads end as `load` says. */
function fontsFor(installed: string[], load: (address: string) => Promise<unknown> = async () => {}) {
  const added: string[] = [], asked: string[] = []
  const context = { font: '', measureText() { return { width: this.font.replace('72px ', '').split(', ').find(name => name === 'monospace' || installed.includes(name))!.length } } }
  vi.stubGlobal('document', { fonts: { add: (face: { name: string, weight: string }) => added.push(`${face.name} ${face.weight}`) } })
  vi.stubGlobal('FontFace', class {
    load
    constructor(name: string, address: string, options: object) {
      asked.push(address)
      Object.assign(this, { name, ...options })
      this.load = () => load(address).then(() => this)
    }
  })
  return { added, asked, context }
}

test('loads a font only where the browser has none of Apple’s', async () => {
  const rounded = ['400', '500', '600', '700'].map(weight => `Demo Rounded ${weight}`)
  for (const [installed, usesRounded, expected] of [
    [[], true, ['Demo Sans 100 900', ...rounded]], [[], false, ['Demo Sans 100 900']],
    [['BlinkMacSystemFont'], true, rounded], [['BlinkMacSystemFont', '"SF Pro Rounded"'], true, []], [['-apple-system', 'ui-rounded'], true, []],
  ] as [string[], boolean, string[]][]) {
    const { added, asked, context } = fontsFor(installed)
    const ready = loadFonts(usesRounded, 'app/fonts/', '1', context)
    expect(asked).toHaveLength(expected.length)
    await ready()
    expect(added).toEqual(expected)
    for (const address of asked) expect(address).toMatch(/^url\("app\/fonts\/[\w-]+\.woff2\?v=1"\)$/)
  }
})

test('starts without a font that fails or takes too long', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { added, context } = fontsFor([], async address => {
    if (address.includes('inter')) throw new Error('404')
    if (address.includes('500')) await new Promise(() => {})
  })
  await loadFonts(true, 'app/fonts/', '1', context)(20)
  expect(added).toEqual(['Demo Rounded 400', 'Demo Rounded 600', 'Demo Rounded 700'])
  expect(warn.mock.calls).toEqual([['[demo] The font inter.woff2 didn’t load']])
  warn.mockRestore()
})

test('the app starts after its fonts are there', () => {
  const code = page('app.html')
  expect(code.indexOf('loadFonts(setup')).toBeLessThan(code.indexOf('await fetch('))
  expect(code.indexOf('await fonts()')).toBeLessThan(code.indexOf('await instantiate('))
})

test('a sound of one language is the one in its folder', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('document', { baseURI: 'https://example.com/demo/app.html' })
  const long = (channels: number) => ({ rate: 1, frames: 10, channels })
  await installSound({ 'a b.caf': long(1), 'de.lproj/a b.caf': long(2) }, 'app/assets/')
  const about = (url: string) => (window as any).mobileOnWebSound.about(url)
  expect(['app/assets/a%20b.caf', 'app/assets/de.lproj/a%20b.caf?v=1', 'app/assets/fr.lproj/a%20b.caf'].map(about)).toEqual([long(1), long(2), undefined])
  vi.unstubAllGlobals()
})

test('engines stop for good', async () => {
  vi.stubGlobal('window', {})
  vi.stubGlobal('addEventListener', () => {})
  const contexts: { state: string }[] = []
  const node = () => ({ gain: {}, connect() {}, disconnect() {} })
  await installSound({}, 'app/assets/', () => {
    const context = { state: 'suspended', destination: {}, createGain: node, resume() { this.state = 'running' }, suspend() { this.state = 'suspended' } }
    contexts.push(context)
    return context
  })
  const [one, two] = [window.mobileOnWebSound.engine(), window.mobileOnWebSound.engine()]
  one.start()
  expect(contexts).toMatchObject([{ state: 'running' }])
  stopSound()
  one.start()
  two.start()
  expect(contexts).toMatchObject([{ state: 'suspended' }])
  expect([one.isRunning, two.isRunning]).toEqual([false, false])
})
