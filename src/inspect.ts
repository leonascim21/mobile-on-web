import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { readManifest } from './expo/project.ts'
import { compiledLines, isGiven } from './generate/conditions.ts'
import { conditionsOf } from './generate/package.ts'
import { filesUnder } from './generate/packages.ts'
import { asOnPhone } from './generate/source.ts'
import { isInterface, openInterface } from './interface.ts'
import { available, simulated } from './runtime.ts'
import { blank, importedModule } from './swift.ts'
import { textsIn, withoutUnknown } from './xcode/info.ts'
import { targetsFor } from './xcode/package.ts'
import { apple } from './apple.ts'
import { fromPods, podsInProject } from './generate/pods.ts'
import { findPodfile, type Podfile } from './xcode/podfile.ts'
import { findResolved, publicUrl } from './xcode/pins.ts'
import { type AppTarget, compiled, findXcodeproj, readAppTargets } from './xcode/project.ts'
import { everySetting, expand, moduleNameOf } from './xcode/settings.ts'

export interface Place { file: string, line: number }
/**
 * A module with no browser version. `inProject` when it isn't Apple's but another target of the project, `fromWeb` when it
 * looks like it is from a package, which only a build downloads.
 */
export interface Missing { module: string, places: Place[], inProject?: true, fromWeb?: true }
export interface Report {
  kind: 'ios'
  root: string
  xcodeproj: string
  /** The folder the Xcode project is in, which its paths start from. */
  base: string
  target: AppTarget
  packageTargets: { name: string, folder: string }[]
  /** The Podfile the project is made with, if it has one. */
  podfile?: Podfile
  /** Products of local packages that reading a Package.swift as text didn't find. */
  unsure: string[]
  swiftFiles: string[]
  swiftBytes: number
  /** Every module the app imports that isn't its own. */
  imports: string[]
  missing: Missing[]
  /** Uses of the Objective-C runtime that a build can't replace. */
  objectiveC: Place[]
  otherLanguages: string[]
  /** Files Xcode compiles that are not code. A build leaves out what is in them. */
  notCompiled: string[]
  secrets: Secret[]
}
export type Secret = Place & { what: string }

export const secrets: [string, RegExp][] = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API key', /\b(?:sk-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36,}|xox[abprs]-[A-Za-z0-9-]{10,})/],
  ['access token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}|\bBearer [\w.~+/-]{20,}/],
  ['possible secret', /\b\w*(?:api_?key|secret|password|access_?token)\w*\s*(?::\s*String\s*)?=\s*"[^"\\\s]{12,}"/i],
]

export function kindOf(folder: string): 'ios' | 'expo' | 'react-native' | undefined {
  if (!existsSync(folder)) throw new Error(`There is no folder at ${resolve(folder)}`)
  const manifest = readManifest(folder), root = resolve(folder)
  if (manifest) {
    const { dependencies = {} } = manifest
    // An Expo project can have a generated ios folder, so this comes first.
    if (dependencies.expo) return 'expo'
    if (dependencies['react-native']) return 'react-native'
  }
  const isReactNative = (folder: string) => !!readManifest(folder)?.dependencies?.['react-native']
  if (!manifest && /^ios$/i.test(basename(root)) && isReactNative(dirname(root))) throw new Error(`This is only the iOS side of a React Native app. Give the folder around it: ${dirname(root)}`)
  const found = findXcodeproj(root)
  // The app can also be in a folder below, such as next to its server.
  if (found) for (let app = dirname(found); app !== root; app = dirname(app)) if (isReactNative(app)) throw new Error(`The React Native app is in a folder below. Give that one: ${app}`)
  return found ? 'ios' : undefined
}

export const noProject = (folder: string) => new Error(`No Xcode project, Expo app or React Native app found in ${folder}`)

/** What Xcode compiles and nothing here can, and storyboards and xibs that can't be read. A launch screen isn't missed: a demo has its own loading screen. */
function notCompiled(folder: string, resources: string[]): string[] {
  return resources
    .flatMap(path => extname(path) === '.lproj' ? readdirSync(join(folder, path)).sort().map(name => join(path, name)) : [path])
    .filter(path => /\.(?:xcmappingmodel|momd?|storyboard|xib|intentdefinition)$/.test(path) && !/^Launch ?Screen\b/i.test(basename(path)) && !(isInterface(path) && existsSync(join(folder, path)) && typeof openInterface(readFileSync(join(folder, path), 'utf8'), path) !== 'string'))
}

function codeUnder(folder: string, skipped: string[]): string[] {
  return filesUnder(folder).map(file => relative(folder, file))
    .filter(name => compiled.has(extname(name)) && !skipped.some(path => name === join(path) || name.startsWith(join(path, '/'))))
    .map(name => join(folder, name))
}

export function inspect(folder: string, wanted?: string): Report {
  const root = resolve(folder)
  const xcodeproj = findXcodeproj(root)
  if (!xcodeproj) throw noProject(root)

  const targets = readAppTargets(xcodeproj)
  const names = targets.map(target => target.name).join(', ')
  if (!targets.length) throw new Error(`${basename(xcodeproj)} has no iOS app target`)
  if (!wanted && targets.length > 1) throw new Error(`${basename(xcodeproj)} has more than one app. Choose with --target: ${names}`)
  const target = wanted ? targets.find(one => one.name === wanted) : targets[0]
  if (!target) throw new Error(`No app target named ${wanted}. There is: ${names}`)

  const base = resolve(xcodeproj, '..')
  const { targets: packageTargets, unknown } = targetsFor(target.localPackages.map(path => join(base, path)), target.products)
  const unsure = target.localPackages.length ? unknown.filter(name => !available.has(name) && !target.webProducts.some(one => one.name === name)) : []
  const appCode = new Set(target.sources.map(file => join(base, file)))
  const podfile = findPodfile(xcodeproj, root, target.name), pods = podfile ? podsInProject(podfile, root) : []
  if (podfile?.pods) target.settings.SWIFT_ACTIVE_COMPILATION_CONDITIONS = `${target.settings.SWIFT_ACTIVE_COMPILATION_CONDITIONS ?? ''} COCOAPODS`.trim()
  const code = [...new Set([...appCode, ...packageTargets.flatMap(one => codeUnder(one.folder, one.skipped)), ...pods.flatMap(one => one.code)])].sort()
  const files = code.filter(file => extname(file) === '.swift')

  const own = new Set([target.name, moduleNameOf(target.name, target.settings), ...packageTargets.map(one => one.name), ...pods.map(one => one.name)])
  const flags = new Set(conditionsOf(target.settings))
  const usesWeb = target.remotePackages.length > 0 || findResolved(xcodeproj, root) !== undefined
  const isFromPods = podfile ? fromPods(podfile) : () => false
  const isFromWeb = (module: string) => !target.otherModules.includes(module) && (usesWeb && !apple.has(module) || isFromPods(module))
  const imports = new Map<string, Place[]>()
  const secretIn = (text: string) => secrets.find(([, pattern]) => pattern.test(text))?.[0]
  const report: Report = {
    kind: 'ios', root, xcodeproj, base, target, swiftFiles: files.map(file => relative(root, file)), swiftBytes: 0, imports: [], missing: [],
    objectiveC: [], secrets: [], unsure,
    ...podfile ? { podfile } : {},
    packageTargets: [...packageTargets, ...pods].map(one => ({ name: one.name, folder: relative(root, one.folder) })),
    otherLanguages: code.filter(file => extname(file) !== '.swift').map(file => relative(root, file)),
    notCompiled: notCompiled(base, target.resources).map(file => relative(root, join(base, file))),
  }
  for (const path of files) {
    const source = readFileSync(path, 'utf8'), file = relative(root, path)
    report.swiftBytes += Buffer.byteLength(source)
    const original = source.split('\n')
    const left = blank(asOnPhone(source)).split('\n')
    // Of a package's own flags nothing is known here.
    const isCompiled = compiledLines(left, appCode.has(path) ? flags : new Set(), module => own.has(module) || unsure.length > 0 || isFromWeb(module))
    blank(source).split('\n').forEach((code, index) => {
      const place = { file, line: index + 1 }
      const module = isCompiled[index] === false ? undefined : importedModule(code)
      // Where only the compiler can say whether a line counts, it also has to say whether the module is there.
      if (module && !own.has(module) && !isGiven(module)) imports.set(module, [...imports.get(module) ?? [], ...isCompiled[index] ? [place] : []])
      if (isCompiled[index] !== false && /@objc\b|@objcMembers\b|#selector\b|#keyPath\b|\bNSClassFromString\b/.test(left[index]!)) report.objectiveC.push(place)
      // A line that is all comment holds no secret the app would ship.
      const what = code.trim() && secretIn(original[index]!)
      if (what) report.secrets.push({ ...place, what })
    })
  }
  const variables = everySetting(target.name, target.settings)
  for (const path of [...target.infoFile ? [target.infoFile] : [], ...target.resources.filter(file => extname(file) === '.plist')]) {
    if (!existsSync(join(base, path))) continue
    for (const { key, value, line } of textsIn(readFileSync(join(base, path), 'utf8'))) {
      // Only the app's own Info.plist has the build settings filled in, and one that isn't there is no secret.
      const what = secretIn(`${key} = "${path === target.infoFile ? withoutUnknown(expand(value, variables)) : value}"`)
      if (what) report.secrets.push({ file: relative(root, join(base, path)), line, what })
    }
  }
  report.imports = [...imports.keys()].sort()
  report.missing = report.imports.filter(module => !available.has(module) && !unsure.includes(module) && imports.get(module)!.length)
    .map(module => ({ module, places: imports.get(module)!, ...(target.otherModules.includes(module) ? { inProject: true } : isFromWeb(module) ? { fromWeb: true } : {}) }))
  return report
}

/** The modules a build can't do without, Apple's under the title given and the project's own after them. */
export function describeMissing(missing: Missing[], title: string): string[] {
  const list = (some: Missing[]) => some.flatMap(({ module, places }) => [`  ${module}`, ...describePlaces(places)])
  const own = missing.filter(one => one.inProject), others = missing.filter(one => !one.inProject)
  return [
    ...(others.length ? [title, ...list(others)] : []),
    ...(own.length ? ['Frameworks and libraries that are targets of this project can’t be built yet. Move their code into a local Swift package:', ...list(own)] : []),
  ]
}

export function describePlaces(places: Place[]): string[] {
  const lines = places.slice(0, 5).map(place => `    ${place.file}:${place.line}`)
  if (places.length > 5) lines.push(`    and ${places.length - 5} more`)
  return lines
}

export const describeSecrets = (secrets: Secret[]): string[] =>
  ['Check these before you publish. Anyone who opens a demo can read what is in it:', ...secrets.map(({ file, line, what }) => `    ${file}:${line} (${what})`)]

/** The report for other programs. It gets passed on, so it leaves out the build settings and scripts, which can have keys in them, and what is secret in an address. */
export const asJson = (report: Report): string => JSON.stringify(report, (key, value) => (
  key === 'settings' || key === 'scripts' ? undefined : value instanceof Map ? [...value.values()] : typeof value === 'string' ? publicUrl(value) : value), 2)

export function describe(report: Report): string {
  const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
  const { target } = report
  const lines = [
    `${target.name}: iOS app, ${count(report.swiftFiles.length, 'Swift file')} (${Math.round(report.swiftBytes / 1024)} KB), ${count(target.resources.length, 'resource')}`,
  ]
  if (report.packageTargets.length) lines.push(`Local modules: ${report.packageTargets.map(one => one.name).join(', ')}`)
  if (target.remotePackages.length) lines.push('Packages from the web, which a build downloads and checks:', ...target.remotePackages.map(one => `    ${publicUrl(one.url)}`))
  if (report.podfile?.pods) lines.push(`Pods from CocoaPods, of which a build takes those the code uses: ${[...report.podfile.pods.values()].map(one => `${one.name} ${one.version}`).join(', ') || 'none'}`)
  else if (report.podfile) lines.push('There is a Podfile and no Podfile.lock. Run “pod install” once: a build needs to know the versions.')
  const found = report.imports.filter(module => available.has(module))
  lines.push('', `Has a browser version: ${found.filter(module => !simulated.has(module)).join(', ') || 'none'}`)
  const pretend = found.filter(module => simulated.has(module))
  if (pretend.length) lines.push(`Simulated, because a browser can’t do it: ${pretend.join(', ')}`)
  const missing = report.missing.filter(one => !one.fromWeb), fromWeb = report.missing.filter(one => one.fromWeb)
  if (fromWeb.length) lines.push(`From packages${report.podfile ? ' or pods' : ''}, or not known: ${fromWeb.map(one => one.module).join(', ')}`)
  if (missing.length) lines.push('', ...describeMissing(missing, 'No browser version, so the app won’t build yet:'))
  if (report.unsure.length) {
    lines.push('', 'Can’t tell where these come from. Their Package.swift is only read as text here, and a build finds out more:', ...report.unsure.map(name => `    ${name}`))
  }
  if (report.objectiveC.length) lines.push('', 'Uses the Objective-C runtime, which the standard web SDK doesn’t have:', ...describePlaces(report.objectiveC))
  if (report.otherLanguages.length) lines.push('', 'Not Swift, so not supported:', ...report.otherLanguages.slice(0, 5).map(file => `    ${file}`))
  if (report.notCompiled.length) lines.push('', 'Can’t be compiled for a browser yet, so what is in them will be missing:', ...report.notCompiled.map(file => `    ${file}`))
  if (report.secrets.length) lines.push('', ...describeSecrets(report.secrets))
  lines.push('', 'This compares framework names only. A build can still find missing pieces inside them.')
  return lines.join('\n')
}
