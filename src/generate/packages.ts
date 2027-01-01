import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, relative, resolve, sep } from 'node:path'
import { home } from '../home.ts'
import { run } from '../run.ts'
import { available, runtime, shims } from '../runtime.ts'
import { type Pin } from '../xcode/pins.ts'
import type { Pod } from '../xcode/podfile.ts'
import { applies, type DumpedCondition, type DumpedSetting } from './package.ts'
import type { PodFiles } from './pods.ts'
import { asOnMac } from './source.ts'
import { fetchPackage, type Wanted } from './web.ts'

type DumpedDependency = Record<string, unknown[]>
export interface DumpedTarget {
  name: string, type: string, path?: string, exclude: string[], sources?: string[], settings: DumpedSetting[], publicHeadersPath?: string
  resources: { path: string, rule: Record<string, unknown> }[]
  dependencies: DumpedDependency[]
}
interface DumpedPackage { path?: string, identity?: string, nameForTargetDependencyResolutionOnly?: string, traits?: { name: string, condition?: DumpedCondition | null }[], requirement?: Record<string, unknown[]>, location?: { remote?: { urlString: string }[], local?: string[] } }
interface Dump {
  name: string
  defaultLocalization?: string | null
  toolsVersion: { _version: string }
  swiftLanguageVersions: string[] | null
  cxxLanguageStandard?: string | null
  dependencies: Record<string, DumpedPackage[]>[]
  products: { name: string, targets: string[] }[]
  targets: DumpedTarget[]
  traits?: { name: string, enabledTraits: string[] }[]
}

export interface Package {
  folder: string
  dump: Dump
  /** What the package calls itself to its own modules. */
  identity: string
  /** For one from the web. */
  pin?: Pin
  /** For one that is a pod: its files and settings, which its podspec says in another way. */
  pod?: PodFiles & { lock: Pod, settings: string[] }
  traits: Set<string>
}

/** Libraries that swiftui-web has its own version of. The original isn't Swift, or needs what a browser hasn't got. */
export const ported = new Set(['maplibre-gl-native-distribution', 'sdwebimage', 'sdwebimageswiftui', 'sdwebimagewebpcoder', 'sentry-cocoa'])

/**
 * Products that can't be built because they are in Objective-C or finished binaries, with our stand-in for each. Mostly they
 * talk to a server that a demo has no use for.
 */
export const standIns: Record<string, Record<string, string>> = {
  cocoalumberjack: { CocoaLumberjack: 'CocoaLumberjack', CocoaLumberjackSwift: 'CocoaLumberjackSwift' },
  iqkeyboardmanager: { IQKeyboardManagerSwift: 'IQKeyboardManagerSwift' },
  'firebase-ios-sdk': {
    ...Object.fromEntries(['FirebaseCore', 'FirebaseAnalytics', 'FirebaseCrashlytics', 'FirebaseMessaging', 'FirebaseRemoteConfig'].map(name => [name, name])),
    FirebaseAnalyticsSwift: 'FirebaseAnalytics', FirebaseAnalyticsWithoutAdIdSupport: 'FirebaseAnalytics', FirebaseAnalyticsOnDeviceConversion: 'FirebaseAnalytics',
    FirebaseAnalyticsCore: 'FirebaseAnalytics', FirebaseAnalyticsIdentitySupport: 'FirebaseAnalytics', FirebaseRemoteConfigSwift: 'FirebaseRemoteConfig',
  },
}
/**
 * The same for targets of packages, where the package turns out to have them in a way that can't be built. Some of these
 * libraries are in Swift since a version, and another library can have the name of one.
 */
export const targetStandIns: Record<string, Record<string, string>> = {
  ...Object.fromEntries(['BEMCheckBox', 'DZNEmptyDataSet', 'FLEX', 'HMSegmentedControl', 'JGProgressHUD', 'MBProgressHUD', 'MJRefresh', 'Reachability', 'SVProgressHUD'].map(name => [name.toLowerCase(), { [name]: name }])),
  // It isn't called what it is as a pod.
  'actionsheetpicker-3.0': { CoreActionSheetPicker: 'CoreActionSheetPicker' },
  'appcenter-sdk-apple': { AppCenter: 'AppCenter', AppCenterAnalytics: 'AppCenterAnalytics', AppCenterCrashes: 'AppCenterCrashes' },
  'bugsnag-cocoa': { Bugsnag: 'Bugsnag' },
  'googlesignin-ios': { GoogleSignIn: 'GoogleSignIn' },
  'uitextview-placeholder': { 'UITextView-Placeholder': 'UITextView_Placeholder' },
}
/** Our own Swift for modules of packages, each in a folder with its name. */
export const parts = join(shims, 'Packages')
/** Those that take the place of a part of a package that is in Objective-C, with the package they are for. */
export const inSwift: Record<string, string> = { RxCocoaRuntime: 'rxswift', UIKitNavigationShim: 'swift-navigation' }

/** SwiftPM's own reading of a manifest. It runs on a copy, so nothing is written into the project. */
async function dumpPackage(folder: string, swift: string): Promise<Dump> {
  // SwiftPM answers with real paths, and a Mac's temporary folder is behind a link.
  const copy = realpathSync(mkdtempSync(join(tmpdir(), 'mobile-on-web-')))
  try {
    for (const name of readdirSync(folder)) if (/^Package(@swift-.+)?\.swift$/.test(name)) {
      cpSync(realpathSync(join(folder, name)), join(copy, name))
      // Xcode reads it on a Mac, and a package can have other targets elsewhere.
      if (process.platform !== 'darwin') writeFileSync(join(copy, name), asOnMac(readFileSync(join(folder, name), 'utf8')))
    }
    const output = await run(swift, ['package', ...home().packageOptions, '--package-path', copy, 'dump-package'])
    const dump: Dump = JSON.parse(output.slice(output.indexOf('{')))
    for (const kind of dump.dependencies) for (const one of kind.fileSystem ?? []) {
      if (one.path && !existsSync(one.path)) one.path = resolve(folder, relative(copy, one.path))
    }
    return dump
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
}

/** The traits a package has on, with those they turn on. */
export function traitsOf(dump: Pick<Dump, 'traits'>, asked: string[] = ['default']): Set<string> {
  const known = new Map((dump.traits ?? []).map(one => [one.name, one.enabledTraits])), on = new Set<string>()
  const add = (name: string) => {
    if (on.has(name) || !known.has(name)) return
    on.add(name)
    known.get(name)!.forEach(add)
  }
  asked.forEach(add)
  on.delete('default')
  return on
}

/** Finds the packages an app needs, on disk or on the web, and says which one a product is from. */
export class Packages {
  readonly #opened = new Map<string, Promise<Package>>()
  readonly #local: Package[] = []
  readonly #swift: string
  readonly #choose: (inside: Wanted[][]) => Promise<Pin[]>
  /** The traits that packages ask of each other. One has all that any of them asks for. */
  readonly #asked = new Map<string, Set<string>>()
  /** Whether a package got more traits after it was first opened, so that what was made of it is out of date. */
  grown = false
  #pins: Promise<Map<string, Pin>> | undefined
  /** `choose` says which commit each package is at. It is only asked if the app needs one from the web. */
  constructor(swift: string, choose: (inside: Wanted[][]) => Promise<Pin[]>) {
    this.#swift = swift
    this.#choose = choose
  }

  #pinned(): Promise<Map<string, Pin>> {
    // What each of the app's own packages takes. The project's own list isn't known here.
    const inside = this.#local.map(one => one.dump.dependencies.flatMap(kind => kind.sourceControl ?? []).flatMap(({ location, requirement }): Wanted[] => {
      const url = location?.remote?.[0]?.urlString, [kind, value] = Object.entries(requirement ?? {})[0] ?? [], first = value?.[0] as any
      if (!url || first === undefined) return []
      return [{ url, requirement: kind === 'range' ? `${JSON.stringify(first.lowerBound)}..<${JSON.stringify(first.upperBound)}` : `${kind}: ${JSON.stringify(first)}` }]
    }))
    return this.#pins ??= this.#choose(inside).then(pins => new Map(pins.map(pin => [pin.identity, pin])))
  }

  /** The app's own packages, with those they name. */
  async openLocal(folder: string): Promise<void> {
    if (this.#local.some(one => one.folder === folder)) return
    const dump = await dumpPackage(folder, this.#swift)
    this.#local.push({ folder, dump, identity: dump.name, traits: traitsOf(dump) })
    for (const kind of dump.dependencies) for (const one of kind.fileSystem ?? []) if (one.path) await this.openLocal(one.path)
  }

  get local(): readonly Package[] { return this.#local }

  /** A package from the web, at the version the project has pinned. */
  async open(identity: string, traits = ['default']): Promise<Package> {
    const known = this.#opened.get(identity), asked = this.#asked.get(identity) ?? new Set()
    traits.forEach(name => asked.add(name))
    this.#asked.set(identity, asked)
    if (known) {
      const one = await known, now = traitsOf(one.dump, [...asked])
      if (now.size > one.traits.size) this.grown = true
      one.traits = now
      return one
    }
    const opening = (async () => {
      const pin = (await this.#pinned()).get(identity)
      if (!pin) throw new Error(`The project’s Package.resolved has no version of ${identity}. Open the project in Xcode once, so that it chooses one.`)
      const folder = await fetchPackage(pin), dump = await this.#read(folder)
      return { folder, dump, pin, identity, traits: traitsOf(dump, [...asked]) }
    })()
    this.#opened.set(identity, opening)
    return opening
  }

  /** A package at one commit always says the same to one compiler, and asking takes half a second. */
  async #read(folder: string): Promise<Dump> {
    const kept = `${folder}.${runtime.swift}.json`
    if (existsSync(kept)) return JSON.parse(readFileSync(kept, 'utf8'))
    const dump = await dumpPackage(folder, this.#swift), part = `${kept}.${process.pid}`
    writeFileSync(part, JSON.stringify(dump))
    renameSync(part, kept)
    return dump
  }

  /** The package that has a product, as seen from one that uses it. `from` is what that one calls the package, if it does. */
  async find(product: string, owner?: Package, from?: string): Promise<Package | 'ported' | { standIn: string } | undefined> {
    const has = (one: Package) => one.dump.products.some(item => item.name === product)
    const near = this.#local.find(has)
    if (near) return near
    const isPorted = available.has(product.replace(/-.*$/, ''))
    const named = (owner ? [owner] : this.#local).flatMap(one => one.dump.dependencies.flatMap(kind => kind.sourceControl ?? [])
      .map(item => ({ ...item, traits: item.traits?.filter(trait => applies(trait.condition, one.traits)) })))
    const candidates: { identity: string, traits?: string[] }[] = named
      .map(one => ({ identity: one.identity!, traits: one.traits?.map(trait => trait.name), name: one.nameForTargetDependencyResolutionOnly }))
      .filter(one => !from || one.identity === from.toLowerCase() || one.name === from)
    if (!owner && (from || !available.has(product))) candidates.push(...from ? [{ identity: from }] : [...(await this.#pinned()).keys()].map(identity => ({ identity })))
    // A package mostly has a product of its own name, so that one goes first and the others may not have to be downloaded.
    candidates.sort((a, b) => Number(b.identity === product.toLowerCase()) - Number(a.identity === product.toLowerCase()))
    for (const { identity, traits } of candidates) {
      const standIn = standIns[identity]?.[product]
      if (standIn) return { standIn }
      if (ported.has(identity)) {
        if (isPorted) return 'ported'
        if (from) return undefined
        continue
      }
      const found = await this.open(identity, traits)
      if (has(found)) return found
    }
    return undefined
  }
}

/** Folders that count as one file, so nothing in them is code of the target. */
const closed = new Set(['.docc', '.playground', '.xcassets', '.xcdatamodeld', '.xcdatamodel', '.xcmappingmodel', '.mlpackage', '.mlmodelc', '.xcodeproj', '.bundle', '.xcframework'])

/** Every file under a folder, also behind links, sorted. */
export function filesUnder(folder: string): string[] {
  const found: string[] = [], seen = new Set<string>()
  const look = (path: string) => {
    const real = realpathSync(path)
    if (seen.has(real)) return
    seen.add(real)
    for (const name of readdirSync(path)) {
      const file = join(path, name)
      if (name.startsWith('.') || !existsSync(file)) continue
      if (statSync(file).isDirectory()) look(file)
      else found.push(file)
    }
  }
  look(folder)
  return found.sort()
}

/** Refuses a package from the web that says some of its files are somewhere else on this computer. SwiftPM only does so when it builds. */
export function checkPlaces(owner: Package, target: DumpedTarget, folder: string): void {
  const inside = [target.publicHeadersPath ?? '', ...target.resources.map(one => one.path), ...target.settings.flatMap(({ kind: { headerSearchPath } }) => (typeof headerSearchPath?._0 === 'string' ? [headerSearchPath._0] : []))]
  const wrong = owner.pin && inside.find(path => relative(owner.folder, resolve(folder, path)).split(sep)[0] === '..')
  if (wrong) throw new Error(`${owner.identity} says that the files of ${target.name} are outside the package, at ${wrong}`)
}

/** Where a target's files are, as SwiftPM looks for them. */
export function folderOf(owner: Package, target: DumpedTarget): string | undefined {
  // SwiftPM only finds that out when it builds, and here the files would be this computer's.
  if (owner.pin && target.path !== undefined && relative(owner.folder, join(owner.folder, target.path)).split(sep)[0] === '..') throw new Error(`${owner.identity} says that the files of ${target.name} are outside the package, at ${target.path}`)
  if (target.path !== undefined) return existsSync(join(owner.folder, target.path)) ? join(owner.folder, target.path) : undefined
  const parents = target.type === 'plugin' ? ['Plugins'] : ['Sources', 'Source', 'src', 'srcs']
  for (const parent of parents.map(name => join(owner.folder, name)).filter(path => existsSync(path))) {
    // A Mac’s disk doesn’t mind capitals.
    const name = readdirSync(parent).find(one => one === target.name) ?? readdirSync(parent).find(one => one.toLowerCase() === target.name.toLowerCase())
    if (name) return join(parent, name)
    // The only target of a package can have its files right there.
    if (owner.dump.targets.filter(one => one.type !== 'test').length === 1) return parent
  }
  return undefined
}

const isIn = (file: string, folder: string, paths: string[]) => paths.some(path => {
  const whole = resolve(folder, path)
  return file === whole || file.startsWith(whole + sep)
})

export interface TargetFiles {
  code: string[]
  headers: string[]
  /** Shaders, which nothing here can compile. */
  shaders: string[]
  resources: { path: string, rule: 'copy' | 'process', files: string[] }[]
}

export const cSources = new Set(['.c', '.cc', '.cpp', '.cxx', '.m', '.mm', '.s', '.S'])
export const cHeaders = new Set(['.h', '.hh', '.hpp', '.hxx', '.inc', '.inl', '.def', '.modulemap'])
/** What Xcode takes as a resource of a package without being told. */
const known = new Set(['.xcassets', '.xcstrings', '.xcdatamodeld', '.xcdatamodel', '.xcmappingmodel', '.storyboard', '.xib', '.lproj'])

/** The files of a target, by what becomes of them. */
export function filesOf(folder: string, target: DumpedTarget): TargetFiles {
  const all = filesUnder(folder).filter(file => !isIn(file, folder, target.exclude))
  const resources = target.resources.map(({ path, rule }) => (
    { path: resolve(folder, path), rule: 'copy' in rule ? 'copy' as const : 'process' as const, files: all.filter(file => isIn(file, folder, [path])) }))
  const taken = new Set(resources.flatMap(one => one.files))
  const code: string[] = [], headers: string[] = [], shaders: string[] = [], found = new Map<string, string[]>()
  for (const file of all) {
    if (taken.has(file)) continue
    const parts = relative(folder, file).split(sep), at = parts.findIndex(part => known.has(extname(part)))
    // What is in a folder that counts as one file belongs to that.
    const shut = parts.slice(0, -1).findIndex(part => closed.has(extname(part)))
    if (at >= 0 && (shut < 0 || shut >= at)) {
      const path = join(folder, ...parts.slice(0, at + 1))
      found.set(path, [...found.get(path) ?? [], file])
      continue
    }
    if (shut >= 0) continue
    // The manifest of a package whose code is at its top.
    if (/^Package(@swift-.+)?\.swift$/.test(parts.join('/'))) continue
    const isChosen = !target.sources || isIn(file, folder, target.sources), kind = extname(file)
    if (cHeaders.has(kind)) headers.push(file)
    else if (!isChosen) continue
    else if (kind === '.metal') shaders.push(file)
    else if (kind === '.swift' || cSources.has(kind)) code.push(file)
  }
  return { code, headers, shaders, resources: [...resources, ...[...found].map(([path, files]) => ({ path, rule: 'process' as const, files }))] }
}
