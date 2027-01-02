import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'
import type { Check } from './chrome.ts'
import type { Config } from './config.ts'
import { whatIsMissing } from './generate/modules.ts'
import type { Report, Secret } from './inspect.ts'
import { isInterface } from './interface.ts'
import { isLocal, reaches } from './live.ts'
import { isWithin } from './paths.ts'
import { runtime } from './runtime.ts'
import { type Pin, publicUrl } from './xcode/pins.ts'

export interface Outcome {
  name: string
  report: Report
  config: Config
  simulated: string[]
  /** Libraries in Objective-C that work here, in a version of our own. */
  rewritten?: string[]
  /** Lines where a number is too big for an `Int` and had to be made smaller, as `file:line`. */
  cut?: string[]
  /** Pictures and sounds that couldn't be converted, and why. */
  lost: string[]
  bytes: number
  wasm: Uint8Array
  fast: boolean
  /** Pods from the web that are in it. */
  pods?: Pin[]
  /** Packages from the web that are in it. */
  packages?: (Pin & { folder: string })[]
  /** Whether their versions were chosen here, because the project doesn't say. */
  chosen?: boolean
  /** The languages the app has, and the one it is made in. */
  languages?: string[]
  development?: string
  check?: Check
  /** Why there is no check, if it isn't for want of a Chrome. */
  unchecked?: string
}

export const licences = fileURLToPath(new URL('../shell/licences', import.meta.url))
export const ownLicence = fileURLToPath(new URL('../LICENSE', import.meta.url))

/** `1 Swift file`, `12 Swift files`. */
export const count = (files: number) => `${files} Swift file${files === 1 ? '' : 's'}`
/** One from a private list has no address. */
const link = ({ identity, url }: Pin) => (url ? `[${identity}](${publicUrl(url)})` : identity)
export const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

/**
 * What the first screen asked for in vain, each once and in order. Not what is after the `?`, which is often a key or the time,
 * and nothing of a live server, which the check leaves out.
 */
const unansweredIn = (warnings: string[], { live }: Config) => [...new Set(warnings.flatMap(text => {
  const [, method, address] = /^\[demo\] No saved answer for (\S+) (\S+)/.exec(text) ?? []
  if (!method || !address || !URL.canParse(address)) return []
  const { protocol, host, pathname } = new URL(address)
  return live.some(one => reaches(one, host)) ? [] : [`${method} ${protocol}//${host}${pathname}`]
}))].sort()

const list = (items: string[]) => items.map(item => `- ${item}`)
const code = (text: string) => `\`${text.replaceAll('`', "'")}\``

/** How opening the demo once went. */
export function checkLines(config: Config, check?: Check, unchecked?: string): string[] {
  const lines: string[] = []
  if (!check) lines.push(`Not checked, because ${unchecked ? `opening it in Chrome didn’t work (${unchecked})` : 'Chrome wasn’t found'}. Open it yourself before you publish.`)
  else {
    lines.push({
      ready: 'Yes. It was opened once in Chrome and showed its first screen (`preview.png`). The other screens are for you to try.',
      failed: '**No. It crashed when it was opened in Chrome.**',
      timeout: '**It didn’t finish loading in Chrome within a minute, or it stopped responding.**',
    }[check.state])
    if (check.errors.length) lines.push('', 'Error messages:', '', ...list(check.errors.map(code)))
    const unanswered = unansweredIn(check.warnings, config)
    if (unanswered.length) {
      lines.push('', 'Its first screen asked for these and got no answer:', '', ...list(unanswered.slice(0, 10).map(code)), ...unanswered.length > 10 ? [`- and ${unanswered.length - 10} more`] : [])
    }
  }
  return lines
}

/** What the settings of the demo change about the app. */
export const changedLines = (config: Config): string[] => [
  ...[...config.overrides].map(([path, file]) => (file === null ? `\`${path}\` is left out.` : `\`${path}\` is replaced by your own version.`)),
  ...config.requests.map(one => `${one.method} \`${one.url}\` gets a saved answer.`),
  ...config.live.map(({ host }) => `Requests to \`${host}\` go to the real server${isLocal(host) ? ', only in a preview on this computer' : ''}.`),
  `${config.requests.length + config.live.length ? 'All other' : 'All'} network requests fail, as if there were no connection.`,
]

/** What to know before a demo with live servers, or with secrets in it, goes on a site. */
export function warningLines(config: Config, secrets: Secret[], check?: Check): string[] {
  const lines: string[] = []
  if (config.live.length) {
    lines.push('', '## It uses real servers', '', ...list([
      ...check ? ['The check above was made without them, so try the demo with `mobile-on-web preview`.'] : [],
      'Each server has to allow the address the demo is on (`Access-Control-Allow-Origin: https://your-site`), not that of a page that embeds it. To try it out, also `http://127.0.0.1:8080`. When one refuses, the browser’s console says what is missing.',
      'What visitors do there is real, and anyone can send what the app sends, also without the demo.',
    ]))
  }
  if (secrets.length) {
    lines.push('', config.live.length ? '## Take these out before you publish' : '## Check before you publish', '',
      `Anyone who opens the demo can read what is compiled into it.${config.live.length ? ' With a key of a live server they can use it themselves, at your cost.' : ''} These look like secrets:`, '',
      ...list(secrets.map(one => `\`${one.file}:${one.line}\` (${one.what})`)))
  }
  return lines
}

/** What a build did, for the person who made it. The same build gives the same report. */
export function reportFor({ name, report, config, simulated, rewritten = [], cut = [], lost, bytes, wasm, fast, packages = [], pods = [], chosen, languages = [], development, check, unchecked }: Outcome): string {
  const compressed = brotliCompressSync(wasm, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_LGWIN]: 24 } }).length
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
  lines.push(...checkLines(config, check, unchecked))
  if (packages.length) {
    lines.push('', '## Packages from the web', '', ...chosen ? ['The project has no `Package.resolved`, so these versions were chosen by the first build on this computer. Another one can get newer ones.', ''] : [],
      ...list(packages.map(one => `${link(one)} ${one.version ?? one.revision.slice(0, 12)}`)))
  }
  if (pods.length) lines.push('', '## Pods from CocoaPods', '', ...list(pods.map(one => `${link(one)} ${one.version}`)))
  lines.push('', '## What isn’t real', '')
  lines.push(...list([
    ...simulated.map(module => `${module} is simulated.`),
    ...rewritten.map(module => `${module} works, but is a version made for the browser, so details can differ.`),
    ...changedLines(config),
    // Why a storyboard or xib isn't there is among what is lost.
    ...report.notCompiled.filter(file => !isInterface(file)).map(whatIsMissing),
    ...cut.map(place => `A number in \`${place}\` doesn’t fit in a browser’s \`Int\` and is a smaller one. \`Int64\` holds it.`),
    ...lost,
    'Icons are similar ones from Lucide. Text has a font close to Apple’s where the visitor’s browser can’t use Apple’s own.',
    'Vibration, widgets, push notifications and work in the background don’t happen. Notifications the app schedules itself come only while the demo is open.',
  ]))
  if (config.arguments.length) lines.push('', `It starts with \`${config.arguments.join(' ')}\`. Add \`?args=…\` to the address to start another way.`)
  if (languages.length > 1) {
    lines.push('', `The app is in ${languages.join(', ')}. The demo shows ${config.language ? `${config.language}, as mobile-on-web.json says` : `the one the visitor’s browser prefers, or else ${development}`}. Add \`?lang=${languages.find(one => one !== (config.language ?? development))}\` to the address to see another one.`)
  }
  lines.push(...warningLines(config, report.secrets, check))
  return lines.join('\n') + '\n'
}

/** The files in a package that say what its licence is. */
export const licencesIn = (folder: string) => readdirSync(folder).filter(name => /^(?:un)?licen[cs]e|^copying|^notice/i.test(name) && isWithin(join(folder, name), folder) && statSync(join(folder, name)).isFile()).sort().map(name => join(folder, name))

/** The licences of what a demo is made of, which have to come with it. `checkouts` has the packages a build downloads. */
export function notices(frameworks: string, checkouts: string, wasi: string, packages: (Pin & { folder: string })[] = [], pods: (Pin & { folder: string })[] = []): string {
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
    ...[...packages, ...pods].map(({ identity, url, folder }, index): [string, string[]] => [`${identity}, a ${index < packages.length ? 'package' : 'pod'} the app uses${url && ` (${publicUrl(url)})`}`,
      licencesIn(folder)]),
  ]
  return noticesOf(parts)
}

export function noticesOf(parts: [string, string[]][]): string {
  return [
    'This demo was made with mobile-on-web. Besides the app itself it contains:', '',
    ...parts.map(([title]) => `- ${title}`), '',
    ...parts.flatMap(([title, files]) => ['='.repeat(80), title, '='.repeat(80), '',
      ...(files.length ? [] : ['It comes without a file that says what its licence is.', '']), ...files.map(file => { if (!existsSync(file)) throw new Error(`Missing licence: ${file}`); return readFileSync(file, 'utf8') })]),
  ].join('\n')
}
