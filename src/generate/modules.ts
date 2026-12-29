import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, extname, join, relative, resolve } from 'node:path'
import { home } from '../home.ts'
import type { Report } from '../inspect.ts'
import { run } from '../run.ts'
import { available, shims, simulated } from '../runtime.ts'
import { blank, importedModule } from '../swift.ts'
import { compiled } from '../xcode/project.ts'
import { moduleNameOf } from '../xcode/settings.ts'
import { withDelegatesThatCanBeMade } from './delegates.ts'
import { type DumpedSetting, type Module, settingsFromPackage, settingsFromXcode } from './package.ts'

/** A module with the files it is made of, by their place in the generated package's Sources/<module>. */
export interface Source extends Module { files: Map<string, string | Uint8Array> }

interface Dump {
  name: string
  defaultLocalization?: string | null
  toolsVersion: { _version: string }
  swiftLanguageVersions: string[] | null
  dependencies: Record<string, { path?: string, identity?: string }[]>[]
  products: { name: string, targets: string[] }[]
  targets: {
    name: string, type: string, path?: string, exclude: string[], sources?: string[], settings: DumpedSetting[]
    resources: { path: string, rule: Record<string, unknown> }[]
    dependencies: Record<string, [string, ...unknown[]]>[]
  }[]
}
interface LocalPackage { folder: string, dump: Dump }

/** SwiftPM's own reading of a manifest. It runs on a copy, so nothing is written into the project. */
async function dumpPackage(folder: string, swift: string): Promise<LocalPackage> {
  // SwiftPM answers with real paths, and a Mac's temporary folder is behind a link.
  const copy = realpathSync(mkdtempSync(join(tmpdir(), 'mobile-on-web-')))
  try {
    for (const name of readdirSync(folder)) if (/^Package(@swift-.+)?\.swift$/.test(name)) cpSync(join(folder, name), join(copy, name))
    const output = await run(swift, ['package', ...home().packageOptions, '--package-path', copy, 'dump-package'])
    const dump: Dump = JSON.parse(output.slice(output.indexOf('{')))
    for (const kind of dump.dependencies) for (const one of kind.fileSystem ?? []) {
      if (one.path && !existsSync(one.path)) one.path = resolve(folder, relative(copy, one.path))
    }
    return { folder, dump }
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
}

export const importsOf = (files: Iterable<string | Uint8Array>): string[] => {
  const found = new Set<string>()
  for (const file of files) {
    if (typeof file !== 'string') continue
    for (const line of blank(file).split('\n')) {
      const module = importedModule(line)
      if (module) found.add(module)
    }
  }
  return [...found].sort()
}

const filesUnder = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' }).map(name => join(folder, name)).filter(path => statSync(path).isFile()).sort()

/** The place of a file in the generated package: its path in the project, which the compiler's messages then show. */
export const placeOf = (file: string, base: string) => relative(base, file).replaceAll('../', '_up/')

/** Everything to compile: the app, its own packages' modules, and our stand-ins. */
export async function modulesFor(report: Report, overrides: Map<string, string | null>, swift: string): Promise<Source[]> {
  const { base, root, target } = report
  const read = (file: string) => readFileSync(file, 'utf8')

  const leftOut = new Set([...overrides].filter(([, replacement]) => replacement === null).map(([path]) => resolve(root, path)))

  const packages: LocalPackage[] = []
  const visit = async (folder: string) => {
    if (packages.some(one => one.folder === folder)) return
    const found = await dumpPackage(folder, swift)
    packages.push(found)
    for (const kind of found.dump.dependencies) for (const one of kind.fileSystem ?? []) if (one.path) await visit(one.path)
  }
  for (const path of target.localPackages) await visit(resolve(base, path))

  const modules = new Map<string, Source>()
  const isAvailable = (name: string) => available.has(name)
  const notThere = (name: string) => new Error(
    `The app uses the package product ${name}, which isn’t in a local package. Packages from the web aren’t supported yet`
    + (target.remotePackages.length ? `:\n${target.remotePackages.map(url => `  ${url}`).join('\n')}` : '.'))
  const addProduct = (name: string) => {
    const owner = packages.find(one => one.dump.products.some(product => product.name === name))
    if (owner) owner.dump.products.find(product => product.name === name)!.targets.forEach(one => addTarget(owner, one))
    else if (!isAvailable(name)) throw notThere(name)
  }
  const addTarget = (owner: LocalPackage, name: string) => {
    const found = owner.dump.targets.find(one => one.name === name)
    if (!found) return addProduct(name)
    if (modules.has(name)) return
    if (found.type !== 'regular') throw new Error(`${owner.dump.name} has a ${found.type} target, ${name}. Only Swift library targets are supported.`)
    const folder = [found.path, ...['Sources', 'Source', 'src', 'srcs'].map(parent => join(parent, name))]
      .filter(path => path !== undefined).map(path => join(owner.folder, path)).find(path => existsSync(path))
    if (!folder) throw new Error(`The sources of ${name} are not where ${owner.dump.name}’s Package.swift says`)

    const within = (file: string, paths: string[]) => paths.some(path => file === join(folder, path) || file.startsWith(join(folder, path) + '/'))
    const files = new Map<string, string | Uint8Array>()
    const resources: string[] = []
    for (const file of filesUnder(folder)) {
      if (within(file, found.exclude)) continue
      const isResource = within(file, found.resources.map(one => one.path))
      if (isResource) files.set(placeOf(file, base), readFileSync(file))
      else if (compiled.has(extname(file)) && (!found.sources || within(file, found.sources))) {
        if (extname(file) !== '.swift' && !leftOut.has(file)) {
          throw new Error(`${relative(root, file)} isn’t Swift, so it can’t be built yet. If the app can do without it, leave it out with null, under "overrides" in mobile-on-web.json.`)
        }
        files.set(placeOf(file, base), read(file))
      }
    }
    for (const { path, rule } of found.resources) {
      resources.push(`.${'copy' in rule ? 'copy' : 'process'}(${JSON.stringify(placeOf(join(folder, path), base))})`)
    }
    const { dump } = owner
    modules.set(name, {
      name, files, resources, defaultLocalization: dump.defaultLocalization ?? undefined, imports: importsOf(files.values()),
      settings: settingsFromPackage(found.settings, Number.parseInt(dump.toolsVersion._version), dump.swiftLanguageVersions),
    })
    for (const dependency of found.dependencies) {
      const [kind, value] = Object.entries(dependency)[0]!
      if (kind === 'product') addProduct(value[0])
      else addTarget(owner, value[0])
    }
  }
  target.products.forEach(addProduct)

  const app = new Map<string, string | Uint8Array>()
  for (const path of target.sources) app.set(placeOf(join(base, path), base), read(join(base, path)))
  for (const [path, replacement] of overrides) {
    const place = placeOf(resolve(root, path), base)
    const holder = [app, ...[...modules.values()].map(module => module.files)].find(files => files.has(place))
    if (!holder) throw new Error(`The override of ${path} matches no Swift file of the app. Paths are from ${root}`)
    if (replacement === null) holder.delete(place)
    else holder.set(place, read(replacement))
  }
  for (const module of modules.values()) module.imports = importsOf(module.files.values())
  // These are extensions of framework types, which only the module they are compiled into can see.
  for (const file of filesUnder(join(shims, 'App'))) app.set(join('MobileOnWeb', basename(file)), read(file))
  const appModule = moduleNameOf(target.name, target.settings)
  if (modules.has(appModule)) throw new Error(`The app and one of its packages both have a module called ${appModule}`)

  const all = [...modules.values(), { name: appModule, isApp: true, files: app, resources: [], imports: importsOf(app.values()), settings: settingsFromXcode(target.settings) }]
  const own = new Set(all.map(module => module.name))
  const standIns = new Map<string, Source>()
  const addStandIn = (name: string) => {
    if (standIns.has(name) || own.has(name)) return
    const folder = join(shims, 'Sources', name)
    const files = new Map(filesUnder(folder).map(file => [relative(folder, file), read(file)]))
    const imports = name === 'WebLibc' ? [] : importsOf(files.values())
    standIns.set(name, { name, files, imports, resources: [], settings: name === 'WebLibc' ? [] : ['.swiftLanguageMode(.v6)'] })
    imports.filter(one => simulated.has(one)).forEach(addStandIn)
  }
  all.flatMap(module => module.imports).filter(name => simulated.has(name)).sort().forEach(addStandIn)
  addStandIn('WebLibc')

  for (const module of all) {
    withDelegatesThatCanBeMade(module.files)
    bringCoreText(module)
    bringConversions(module)
  }
  return [...standIns.values(), ...all]
}

/** On an iPhone, UIKit brings Core Text with it. Here it is a module of its own, which few apps need. */
export function bringCoreText(module: Source): void {
  const uses = [...module.files.values()].some(file => typeof file === 'string' && /\bk?CT(?:Font|Frame|Glyph|Line|ParagraphStyle|Run|TextAlignment|Typesetter)/.test(blank(file)))
  if (!uses) return
  module.files.set('MobileOnWeb/CoreText.swift', '@_exported import CoreText\n')
  module.imports = [...new Set([...module.imports, 'CoreText'])].sort()
}

/**
 * On an iPhone, `Int(date.timeIntervalSince1970 * 1000)` fits. In a browser an `Int` has 32 bits, and Swift's own conversion
 * stops the app when a number is too big. A module's own conversion is used before Swift's: this one keeps the low 31 bits
 * and the sign, so that a number used as a seed, an identifier or with `%` still works. A `CGFloat` is a `Double` here.
 */
const conversions = `import Foundation

extension Int {
    private nonisolated init(low value: Int64) {
        self = Int(exactly: value) ?? (value < 0 ? -1 : 1) * Int(truncatingIfNeeded: value.magnitude & 0x7FFF_FFFF)
    }
    nonisolated init(_ value: Int64) { self.init(low: value) }
    nonisolated init(_ value: Double) { self.init(low: Int64(value)) }
    nonisolated init(_ value: Float) { self.init(low: Int64(value)) }
    nonisolated init(_ value: UInt32) { self.init(low: Int64(value)) }
    nonisolated init(_ value: UInt64) { self.init(low: Int64(truncatingIfNeeded: value & 0x7FFF_FFFF_FFFF_FFFF)) }
}
`

export function bringConversions(module: Source): void {
  if (![...module.files].some(([name, file]) => name.endsWith('.swift') && typeof file === 'string' && /\bInt(?:\.init\b|\()/.test(blank(file)))) return
  module.files.set('MobileOnWeb/Int.swift', conversions)
  module.imports = [...new Set([...module.imports, 'Foundation'])].sort()
}
