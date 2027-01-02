import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Check } from '../chrome.ts'
import type { Config } from '../config.ts'
import { changedLines, checkLines, licences, licencesIn, megabytes, noticesOf, ownLicence, warningLines } from '../report.ts'
import type { ExpoReport } from './inspect.ts'
import type { StandIn } from './modules.ts'
import { packageOf } from './project.ts'

export interface ExpoOutcome {
  name: string
  report: ExpoReport
  config: Config
  /** What stood in for packages, also for those that other packages use. */
  used: StandIn[]
  /** Packages that were added for the browser, and their versions. */
  added: Record<string, string>
  bytes: number
  compressed: number
  fast: boolean
  check?: Check
  unchecked?: string
}

const list = (items: string[]) => items.map(item => `- ${item}`)

/** What a build did, for the person who made it. The same build gives the same report. */
export function reportExpo({ name, report, config, used, added, bytes, compressed, fast, check, unchecked }: ExpoOutcome): string {
  const files = report.codeFiles.length, pretend = used.filter(one => !one.works), isOwn = (name: string) => report.packages.includes(packageOf(name)!)
  const works = used.map(one => ({ ...one, names: one.names.filter(isOwn) })).filter(one => one.works && one.names.length)
  return [
    `# ${name} on the web`, '',
    `Built from ${files} code file${files === 1 ? '' : 's'} with ${report.kind === 'expo' ? 'Expo' : 'React Native'} ${report.version}${Object.entries(added).map(([one, version], index, all) => `${index === 0 ? ', and for the browser ' : index === all.length - 1 ? ' and ' : ', '}${one} ${version}`).join('')}.`, '',
    '- `site/` is the demo. Put it on any static host.',
    '- `embed.html` shows how to put it in another page.', '',
    '## Size', '',
    `The app’s code is ${megabytes(bytes)}, or about ${megabytes(compressed)} from a host that compresses with Brotli. Pictures, fonts and sounds come on top of that.`,
    ...(fast ? ['', '**This is a fast build, for trying things out.** Build without `--fast` before you publish: it will be smaller.'] : []), '',
    '## Does it run?', '',
    ...checkLines(config, check, unchecked), '',
    '## What isn’t real', '',
    ...list([
      ...pretend.map(one => `${one.names.join(', ')} ${one.names.length > 1 ? 'are' : 'is'} simulated.${one.note ? ` ${one.note}` : ''}`),
      ...works.filter(one => one.note).map(one => `${one.names.join(', ')}: ${one.note}`),
      ...works.length ? [`These work, but at least partly in a version made for the browser, so details can differ: ${works.flatMap(one => one.names).sort().join(', ')}.`] : [],
      ...report.nativeModules.map(({ isView, name, file, line }) => `\`Native${isView ? 'Views' : 'Modules'}.${name}\` is the app’s own native code (\`${file}:${line}\`), which isn’t in the demo. ${isView ? 'In its place is an empty view.' : 'Its functions do nothing.'} You can give another one under "overrides".`),
      ...report.problems,
      ...report.serverFiles.map(file => `\`${file}\` runs on a server, so it isn’t in the demo.`),
      ...changedLines(config),
      'The app’s own code sees an iPhone, and its packages see a browser. Where a package has less to offer there, so does the demo.',
      'Text has a font close to Apple’s where the visitor’s browser can’t use Apple’s own.',
      'Vibration, widgets, push notifications and work in the background don’t happen.',
    ]),
    ...warningLines(config, report.secrets, check),
  ].join('\n') + '\n'
}

/** What some files of ours are made from, by their path in `shims/Expo`. */
const madeFrom: [file: string, title: string, licence: string][] = [
  ['react-native/View.js', 'react-native-web, which our views and texts are made after (https://github.com/necolas/react-native-web)', 'react-native-web.txt'],
  ['symbols/data.js', 'Lucide, the icons (https://lucide.dev)', 'lucide.txt'],
  ['kit/map/land.json', 'World Atlas, the coasts and borders of maps (https://github.com/topojson/world-atlas)', 'world-atlas.txt'],
  ['native/sqlite/wasm.js', 'SQLite, the database (https://sqlite.org)', 'sqlite.txt'],
  ['kit/hashes.js', 'BlurHash and ThumbHash, whose ways of writing a blurred picture we follow (https://github.com/woltapp/blurhash, https://github.com/evanw/thumbhash)', 'hashes.txt'],
  ['kit/chart-maths.js', 'DGCharts, whose charts ours are made after (https://github.com/ChartsOrg/Charts)', 'dgcharts.txt'],
  ['native/crypto/noble/hashes.js', 'noble-hashes (https://github.com/paulmillr/noble-hashes)', 'noble.txt'],
  ['native/crypto/noble/ciphers.js', 'noble-ciphers (https://github.com/paulmillr/noble-ciphers)', 'noble.txt'],
  ['native/crypto/noble/curves.js', 'noble-curves (https://github.com/paulmillr/noble-curves)', 'noble.txt'],
]

/** The licences of what a demo is made of, which have to come with it. `folders` are those of the packages in it, `own` the files of ours. */
export function expoNotices(folders: string[], own: string[], isRounded: boolean): string {
  const packages = new Map<string, string>()
  for (const folder of folders) {
    const { name, version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
    if (name) packages.set(`${name} ${version}${typeof license === 'string' ? ` (${license})` : ''}`, folder)
  }
  return noticesOf([
    ['mobile-on-web, the page around the app (https://github.com/leonascim21/mobile-on-web)', [ownLicence]],
    ['Inter, a font, changed (https://github.com/rsms/inter)', [join(licences, 'inter.txt')]],
    ...isRounded ? [['Open Runde, a font, changed (https://github.com/lauridskern/open-runde)', [join(licences, 'open-runde.txt')]] as [string, string[]]] : [],
    ...madeFrom.filter(([file]) => own.includes(file)).map(([, title, licence]): [string, string[]] => [title, [join(licences, licence)]]),
    ...[...packages].sort(([a], [b]) => (a < b ? -1 : 1)).map(([title, folder]): [string, string[]] => [title, licencesIn(folder)]),
  ])
}
