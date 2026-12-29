import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'
import type { Check } from './chrome.ts'
import type { Config } from './config.ts'
import type { Report } from './inspect.ts'
import { runtime } from './runtime.ts'

export interface Outcome {
  name: string
  report: Report
  config: Config
  simulated: string[]
  /** Lines where a number is too big for an `Int` and had to be made smaller, as `file:line`. */
  cut?: string[]
  /** Pictures and sounds that couldn't be converted, and why. */
  lost: string[]
  bytes: number
  wasm: Uint8Array
  fast: boolean
  check?: Check
  /** Why there is no check, if it isn't for want of a Chrome. */
  unchecked?: string
}

const licences = fileURLToPath(new URL('../shell/licences', import.meta.url))
const ownLicence = fileURLToPath(new URL('../LICENSE', import.meta.url))

/** `1 Swift file`, `12 Swift files`. */
export const count = (files: number) => `${files} Swift file${files === 1 ? '' : 's'}`
const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

/** What a build did, for the person who made it. The same build gives the same report. */
export function reportFor({ name, report, config, simulated, cut = [], lost, bytes, wasm, fast, check, unchecked }: Outcome): string {
  const list = (items: string[]) => items.map(item => `- ${item}`)
  const compressed = brotliCompressSync(wasm, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 24 } }).length
  const lines = [
    `# ${name} on the web`, '',
    `Built from ${count(report.swiftFiles.length)} with Swift ${runtime.swift} and swiftui-web ${runtime.swiftuiWeb.commit.slice(0, 7)}.`, '',
    '- `site/` is the demo. Put it on any static host.',
    '- `embed.html` shows how to put it in another page.', '',
    '## Size', '',
    `The app is ${megabytes(bytes)}, or about ${megabytes(compressed)} from a host that compresses with Brotli.`,
    ...(fast ? ['', '**This is a fast build, for trying things out.** Build without `--fast` before you publish: it will be several times smaller.'] : []), '',
    '## Does it run?', '',
  ]
  if (!check) lines.push(`Not checked, because ${unchecked ? `opening it in Chrome didn’t work (${unchecked})` : 'Chrome wasn’t found'}. Open it yourself before you publish.`)
  else {
    lines.push({
      ready: 'Yes. It was opened once in Chrome and showed its first screen (`preview.png`). The other screens are for you to try.',
      failed: '**No. It crashed when it was opened in Chrome.**',
      timeout: '**It didn’t finish loading in Chrome within a minute, or it stopped responding.**',
    }[check.state])
    if (check.errors.length) lines.push('', 'Error messages:', '', ...list(check.errors.map(text => `\`${text.replaceAll('`', "'")}\``)))
  }
  lines.push('', '## What isn’t real', '')
  lines.push(...list([
    ...simulated.map(module => `${module} is simulated.`),
    ...[...config.overrides].map(([path, file]) => (file === null ? `\`${path}\` is left out.` : `\`${path}\` is replaced by your own version.`)),
    ...config.requests.map(one => `${one.method} \`${one.url}\` gets a saved answer.`),
    `${config.requests.length ? 'All other' : 'All'} network requests fail, as if there were no connection.`,
    ...report.notCompiled.map(file => `What is in \`${file}\` is missing, because it can’t be compiled for a browser yet.`),
    ...cut.map(place => `A number in \`${place}\` doesn’t fit in a browser’s \`Int\` and is a smaller one. \`Int64\` holds it.`),
    ...lost,
    'Icons are similar ones from Lucide. Text has a font close to Apple’s where the visitor’s browser can’t use Apple’s own.',
    'Vibration, widgets, notifications and work in the background don’t happen.',
  ]))
  if (config.arguments.length) lines.push('', `It starts with \`${config.arguments.join(' ')}\`. Add \`?args=…\` to the address to start another way.`)
  if (report.secrets.length) {
    lines.push('', '## Check before you publish', '', 'Anyone who opens the demo can read what is compiled into it. These look like secrets:', '',
      ...list(report.secrets.map(one => `\`${one.file}:${one.line}\` (${one.what})`)))
  }
  return lines.join('\n') + '\n'
}

/** The licences of what a demo is made of, which have to come with it. `checkouts` has the packages a build downloads. */
export function notices(frameworks: string, checkouts: string, wasi: string): string {
  const parts: [string, string[]][] = [
    ['mobile-on-web, the page around the app (https://github.com/leonascim21/mobile-on-web)', [ownLicence]],
    ['swiftui-web (https://github.com/iamcgn/swiftui-web)', [join(frameworks, 'NOTICE'), join(frameworks, 'LICENSE')]],
    ['Lucide, the icons (https://lucide.dev)', [join(licences, 'lucide.txt')]],
    ['Inter, a font, changed (https://github.com/rsms/inter)', [join(licences, 'inter.txt')]],
    ['Open Runde, a font, changed (https://github.com/lauridskern/open-runde)', [join(licences, 'open-runde.txt')]],
    // Swift's own licence, which its packages have as well.
    ['The Swift standard library and Foundation (https://swift.org)', [join(checkouts, 'swift-syntax/LICENSE.txt')]],
    ['wasi-libc, the C library (https://github.com/WebAssembly/wasi-libc)', [join(licences, 'wasi-libc.txt')]],
    ['JavaScriptKit (https://github.com/swiftwasm/JavaScriptKit)', [join(checkouts, 'JavaScriptKit/LICENSE')]],
    ['browser_wasi_shim (https://github.com/bjorn3/browser_wasi_shim)', [join(wasi, 'LICENSE-MIT')]],
  ]
  return [
    'This demo was made with mobile-on-web. Besides the app itself it contains:', '',
    ...parts.map(([title]) => `- ${title}`), '',
    ...parts.flatMap(([title, files]) => ['='.repeat(80), title, '='.repeat(80), '',
      ...files.map(file => { if (!existsSync(file)) throw new Error(`Missing licence: ${file}`); return readFileSync(file, 'utf8') })]),
  ].join('\n')
}
