import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, extname, join, relative, resolve } from 'node:path'
import { withoutObjectiveC } from './generate/source.ts'
import { available, simulated } from './runtime.ts'
import { blank, importedModule } from './swift.ts'
import { targetsFor } from './xcode/package.ts'
import { type AppTarget, findXcodeproj, readAppTargets } from './xcode/project.ts'

export interface Place { file: string, line: number }
export interface Report {
  kind: 'ios'
  root: string
  /** The folder the Xcode project is in, which its paths start from. */
  base: string
  target: AppTarget
  packageTargets: { name: string, folder: string }[]
  swiftFiles: string[]
  swiftBytes: number
  /** Every module the app imports that isn't its own. */
  imports: string[]
  missing: { module: string, places: Place[] }[]
  /** Uses of the Objective-C runtime that a build can't replace. */
  objectiveC: Place[]
  otherLanguages: string[]
  secrets: (Place & { what: string })[]
}

const secrets: [string, RegExp][] = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API key', /\b(?:sk-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36,}|xox[abprs]-[A-Za-z0-9-]{10,})/],
  ['possible secret', /\b\w*(?:api_?key|secret|password|access_?token)\w*\s*(?::\s*String\s*)?=\s*"[^"\\\s]{12,}"/i],
]

export function kindOf(folder: string): 'ios' | 'expo' | undefined {
  const manifest = join(folder, 'package.json')
  if (existsSync(manifest)) {
    const { dependencies = {} } = JSON.parse(readFileSync(manifest, 'utf8'))
    // An Expo project can have a generated ios folder, so this comes first.
    if (dependencies.expo) return 'expo'
  }
  return findXcodeproj(folder) ? 'ios' : undefined
}

function swiftUnder(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter(name => extname(name) === '.swift').map(name => join(folder, name))
}

export function inspect(folder: string, wanted?: string): Report {
  const root = resolve(folder)
  if (!existsSync(root)) throw new Error(`There is no folder at ${root}`)
  if (kindOf(root) === 'expo') throw new Error('This is an Expo project. Expo isn’t supported yet, only native iOS.')
  const xcodeproj = findXcodeproj(root)
  if (!xcodeproj) throw new Error(`No Xcode project found in ${root}`)

  const targets = readAppTargets(xcodeproj)
  const names = targets.map(target => target.name).join(', ')
  if (!targets.length) throw new Error(`${basename(xcodeproj)} has no iOS app target`)
  if (!wanted && targets.length > 1) throw new Error(`${basename(xcodeproj)} has more than one app. Choose with --target: ${names}`)
  const target = wanted ? targets.find(one => one.name === wanted) : targets[0]
  if (!target) throw new Error(`No app target named ${wanted}. There is: ${names}`)

  const base = resolve(xcodeproj, '..')
  const packageTargets = target.localPackages.flatMap(path =>
    targetsFor(join(base, path), target.products).map(({ name, path: own }) => ({ name, folder: join(base, path, own) })))
  const files = [
    ...target.sources.filter(file => extname(file) === '.swift').map(file => join(base, file)),
    ...packageTargets.flatMap(one => swiftUnder(one.folder)),
  ].sort()

  const own = new Set([target.name, ...packageTargets.map(one => one.name)])
  const imports = new Map<string, Place[]>()
  const report: Report = {
    kind: 'ios', root, base, target, swiftFiles: files.map(file => relative(root, file)), swiftBytes: 0, imports: [], missing: [],
    objectiveC: [], secrets: [],
    packageTargets: packageTargets.map(one => ({ name: one.name, folder: relative(root, one.folder) })),
    otherLanguages: target.sources.filter(file => extname(file) !== '.swift'),
  }
  for (const path of files) {
    const source = readFileSync(path, 'utf8'), file = relative(root, path)
    report.swiftBytes += Buffer.byteLength(source)
    const original = source.split('\n')
    const left = blank(withoutObjectiveC(source)).split('\n')
    blank(source).split('\n').forEach((code, index) => {
      const place = { file, line: index + 1 }
      const module = importedModule(code)
      if (module && !own.has(module)) imports.set(module, [...imports.get(module) ?? [], place])
      if (/@objc\b|@objcMembers\b|#selector\b|#keyPath\b|\bNSClassFromString\b/.test(left[index]!)) report.objectiveC.push(place)
      // A line that is all comment holds no secret the app would ship.
      const what = code.trim() && secrets.find(([, pattern]) => pattern.test(original[index]!))?.[0]
      if (what) report.secrets.push({ ...place, what })
    })
  }
  report.imports = [...imports.keys()].sort()
  report.missing = report.imports.filter(module => !available.has(module)).map(module => ({ module, places: imports.get(module)! }))
  return report
}

export function describePlaces(places: Place[]): string[] {
  const lines = places.slice(0, 5).map(place => `    ${place.file}:${place.line}`)
  if (places.length > 5) lines.push(`    and ${places.length - 5} more`)
  return lines
}

export function describe(report: Report): string {
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
  const { target } = report
  const lines = [
    `${target.name}: iOS app, ${count(report.swiftFiles.length, 'Swift file')} (${Math.round(report.swiftBytes / 1024)} KB), ${count(target.resources.length, 'resource')}`,
  ]
  if (report.packageTargets.length) lines.push(`Local modules: ${report.packageTargets.map(one => one.name).join(', ')}`)
  if (target.remotePackages.length) lines.push('Packages from the web, not checked:', ...target.remotePackages.map(url => `    ${url}`))
  const found = report.imports.filter(module => available.has(module))
  lines.push('', `Has a browser version: ${found.filter(module => !simulated.has(module)).join(', ') || 'none'}`)
  const pretend = found.filter(module => simulated.has(module))
  if (pretend.length) lines.push(`Simulated, because a browser can’t do it: ${pretend.join(', ')}`)
  if (report.missing.length) {
    lines.push('', 'No browser version, so the app won’t build yet:')
    for (const { module, places } of report.missing) lines.push(`  ${module}`, ...describePlaces(places))
  }
  if (report.objectiveC.length) lines.push('', 'Uses the Objective-C runtime, which the standard web SDK doesn’t have:', ...describePlaces(report.objectiveC))
  if (report.otherLanguages.length) lines.push('', 'Not Swift, so not supported:', ...report.otherLanguages.slice(0, 5).map(file => `    ${file}`))
  if (report.secrets.length) {
    lines.push('', 'Check these before you publish. Anyone who opens a demo can read what is compiled into it:')
    for (const { what, ...place } of report.secrets) lines.push(`    ${place.file}:${place.line} (${what})`)
  }
  lines.push('', 'This compares framework names only. A build can still find missing pieces inside them.')
  return lines.join('\n')
}
