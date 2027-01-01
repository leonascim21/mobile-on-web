import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { apple } from '../apple.ts'
import { isWithin } from '../paths.ts'
import { available } from '../runtime.ts'
import { identityOf, type Pin, publicUrl } from '../xcode/pins.ts'
import { moduleOfPod, type Pod, type Podfile } from '../xcode/podfile.ts'
import { type PodTargets, podTargetsIn } from '../xcode/project.ts'
import { type Setting, withSettings } from '../xcode/settings.ts'
import { settingsFromXcode } from './package.ts'
import { cHeaders, cSources, type Package, parts as ours, type TargetFiles } from './packages.ts'
import { commitOf, fetchArchive, fetchPackage, fetchPodspec, httpsOf, podspecPlace } from './web.ts'

/** What a podspec says, as the JSON that CocoaPods makes of it. */
export type Podspec = Record<string | symbol, any>

/** Pods of libraries that swiftui-web has its own version of, as for packages. */
const ported = new Set(['MapLibre', 'SDWebImage', 'SDWebImageSwiftUI', 'SDWebImageWebPCoder', 'Sentry'])

/**
 * Pods that can't be built, mostly because they are in Objective-C, with our stand-in for each module: a folder in
 * shims/Packages with the module's name. It goes by the pod's name, as another pod can have a module of the same name.
 */
const standIns: Record<string, string[]> = {
  ...Object.fromEntries([
    'BEMCheckBox', 'Bugsnag', 'CocoaLumberjack', 'Crashlytics', 'DZNEmptyDataSet', 'FLEX', 'Fabric', 'Firebase', 'FirebaseAnalytics', 'FirebaseCore', 'FirebaseCrashlytics', 'FirebaseMessaging',
    'FirebaseRemoteConfig', 'GoogleSignIn', 'HMSegmentedControl', 'IQKeyboardManager', 'IQKeyboardManagerSwift', 'JGProgressHUD', 'MBProgressHUD', 'MJRefresh', 'Reachability', 'SVProgressHUD', 'Toast',
  ].map(name => [name, [name]])),
  'ActionSheetPicker-3.0': ['ActionSheetPicker_3_0'],
  AppCenter: ['AppCenter', 'AppCenterAnalytics', 'AppCenterCrashes'],
  'UITextView+Placeholder': ['UITextView_Placeholder'],
}
/** Those that are in Swift since a version, and are built from there on. */
const inSwiftSince: Record<string, number> = { BEMCheckBox: 2 }

/** The modules of our stand-in for a pod, or that swiftui-web has its own version of it. One that isn't written yet doesn't count. */
export function replacementFor(pod: Pod, podfile: Podfile): string[] | 'ported' | undefined {
  const { name, version } = pod
  const modules = Object.hasOwn(standIns, name) && !(Number.parseInt(version) >= inSwiftSince[name]!) ? standIns[name]!.filter(one => existsSync(join(ours, one))) : []
  if (!ported.has(name) && !modules.length || isOwnSwift(pod, podfile)) return undefined
  return ported.has(name) ? 'ported' : modules
}

/** Those that the library itself has in Swift, so that a copy of it in the project looks like a pod of the project's own. */
const inSwiftAlready = new Set(['IQKeyboardManagerSwift', 'SDWebImageSwiftUI'])

/**
 * Whether a pod is the project's own and only has the name of a well-known one. Those are in Objective-C. One from a private
 * list or an address can only be looked at if it is in the Pods folder.
 */
function isOwnSwift(pod: Pod, podfile: Podfile): boolean {
  if (inSwiftAlready.has(pod.name) || !pod.source && !pod.list) return false
  const isFromWeb = pod.source?.path === undefined, folder = isFromWeb ? join(podfile.folder, 'Pods', pod.name) : pathOf(podfile, pod)
  if (isFromWeb && !podfile.isInstalled || !existsSync(folder)) return false
  const spec = podspecHere(podfile, pod)
  const code = spec ? reading(pod.name, () => filesOfPod(folder, partsOf(pod.specs, spec), isFromWeb)).code : listingOf(folder, isFromWeb).files.filter(file => extname(file) === '.swift' || cSources.has(extname(file)))
  return code.length > 0 && code.every(file => extname(file) === '.swift')
}

/** Pods in Swift with a part in Objective-C that we have in Swift, in a folder of shims/Packages. As a package that part is a module of its own. */
export const swiftParts: Record<string, string> = { RxCocoa: 'RxCocoaRuntime' }

/** What a library is called as a package, where that isn't the pod's name in small letters. The changes in edits.ts go by it. */
export const asPackage: Record<string, string> = { GoogleSignInSwiftSupport: 'googlesignin-ios', ReachabilitySwift: 'reachability.swift', RevenueCat: 'purchases-ios', RxCocoa: 'rxswift', RxRelay: 'rxswift' }

const list = (value: any): any[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value])

/** Names the pod in whatever is wrong with its podspec, which anybody can have written. */
function reading<T>(name: string, read: () => T): T {
  try { return read() } catch (error) { throw new Error(`The podspec of ${name} can’t be used: ${(error as Error).message}`) }
}

/** Marks what stands in for a podspec and only has the parts that are used, all in one. */
const installed = Symbol('installed')

/** The podspecs of the parts of a pod that are used, each behind those it is in. The parts for other systems aren't there. */
export function partsOf(specs: string[], spec: Podspec): Podspec[][] {
  if (spec[installed]) return [[spec]]
  return specs.flatMap(name => {
    const chain = [spec]
    for (const word of name.split('/').slice(1)) {
      const next = list(chain.at(-1)!.subspecs).find(one => one?.name === word)
      // Tests can be in a lock as well.
      if (!next) return []
      chain.push(next)
    }
    const systems = chain.map(({ platforms }) => (typeof platforms === 'string' ? [platforms] : Array.isArray(platforms) ? platforms : Object.keys(platforms ?? {}))).findLast(names => names.length)
    return !systems || systems.includes('ios') ? [chain] : []
  })
}

/** What a part says about something itself. It doesn't get names of files from the parts it is in. */
const own = (part: Podspec[], name: string): any[] => { const spec = part.at(-1)!; return [...list(spec[name]), ...list(spec.ios?.[name])] }
const patternsOf = (parts: Podspec[][], name: string): string[] => parts.flatMap(part => own(part, name))

/** `a.{h,m}` as `a.h` and `a.m`. */
function expanded(pattern: string): string[] {
  if (pattern.length > 2000) throw new Error(`“${pattern.slice(0, 60)}…” is too long for the name of a file`)
  let all = [pattern]
  while (all.some(one => /\{[^{}]*\}/.test(one))) {
    all = [...new Set(all.flatMap(one => {
      const [, before, inside, after] = /^([^]*?)\{([^{}]*)\}([^]*)$/.exec(one) ?? []
      return inside === undefined ? [one] : inside.split(',').map(word => before + word + after)
    }))]
    if (all.length > 1000) throw new Error(`“${pattern.slice(0, 60)}…” stands for too many names`)
  }
  return all
}

/** Whether a letter is in a set such as `[a-z]` or `[^._]`, by what is between the brackets. */
function isInSet(letter: string, set: string): boolean {
  const isNot = /^[!^]/.test(set), all = isNot ? set.slice(1) : set
  let found = false
  for (let i = 0; i < all.length; i++) {
    if (all[i + 1] === '-' && i + 2 < all.length) { found ||= all[i]! <= letter && letter <= all[i + 2]!; i += 2 } else found ||= all[i] === letter
  }
  return found !== isNot
}

/** Says of the name of a file or folder whether it goes with a part of a pattern. A `*` or `?` leaves out what starts with a dot. */
function nameMatcher(pattern: string): (name: string) => boolean {
  const steps: ('*' | ((letter: string) => boolean))[] = []
  for (let i = 0; i < pattern.length; i++) {
    const letter = pattern[i]!, set = letter === '[' && /^\[([!^]?[^\]]+)\]/.exec(pattern.slice(i))
    if (set) { steps.push(one => isInSet(one, set[1]!)); i += set[0].length - 1 }
    else if (letter === '*') { if (steps.at(-1) !== '*') steps.push('*') }
    else if (letter === '?') steps.push(() => true)
    else { const own = letter === '\\' ? pattern[++i] : letter; steps.push(one => one === own) }
  }
  const isOpen = /^[*?]/.test(pattern)
  return name => {
    if (isOpen && name.startsWith('.')) return false
    // Only the last star is ever tried again, so that no pattern takes long.
    let step = 0, star = -1, from = 0
    for (let at = 0; at < name.length;) {
      const next = steps[step]
      if (next === '*') { star = step++; from = at } else if (next?.(name[at]!)) { step++; at++ } else if (star < 0) return false
      else { step = star + 1; at = ++from }
    }
    while (steps[step] === '*') step++
    return step === steps.length
  }
}

/** A pattern as Ruby reads it, which CocoaPods does without minding capitals. */
function matcher(pattern: string): (path: string) => boolean {
  // Two `**` in a row say the same as one, and each more takes its time with every file.
  const parts = pattern.toLowerCase().replace(/(?<=^|\/)(?:\*\*\/)+/g, '**/').split('/'), tests = parts.map((part, index) => (part === '**' && index < parts.length - 1 ? '**' : nameMatcher(part)))
  // Where in the pattern one can be. A `**` can stand for no folder at all.
  const reach = (places: number[]) => { const all = new Set<number>(); for (let one of places) for (all.add(one); tests[one] === '**'; all.add(++one)); return [...all] }
  return path => {
    let places = reach([0])
    for (const name of path.toLowerCase().split('/')) {
      places = reach(places.flatMap(place => { const test = tests[place]; return test === '**' ? name.startsWith('.') ? [] : [place] : test?.(name) ? [place + 1] : [] }))
      if (!places.length) return false
    }
    return places.includes(tests.length)
  }
}

/** What is in a folder, by its paths from there. */
export interface Listing { files: string[], folders: string[] }

/** Lists a folder. In a pod from the web, a link that leads out of it isn't there: what is behind it is this computer's own. */
export function listingOf(folder: string, isFromWeb: boolean): Listing {
  const found: Listing = { files: [], folders: [] }
  const look = (path: string) => {
    for (const entry of readdirSync(join(folder, path), { withFileTypes: true })) {
      if (entry.name === '.git') continue
      const name = path ? `${path}/${entry.name}` : entry.name, isLink = entry.isSymbolicLink()
      if (isLink && (!existsSync(join(folder, name)) || isFromWeb && !isWithin(join(folder, name), folder))) continue
      if (isLink ? statSync(join(folder, name)).isDirectory() : entry.isDirectory()) {
        found.folders.push(name)
        if (!isLink) look(name)
      } else if (isLink ? statSync(join(folder, name)).isFile() : entry.isFile()) found.files.push(name)
    }
  }
  look('')
  found.files.sort()
  found.folders.sort()
  return found
}

/** What a folder stands for among the source files: those in it that CocoaPods knows, but not in the folders in it. */
const sourcesIn = '*{.m,.mm,.i,.c,.cc,.cxx,.cpp,.c++,.swift,.h,.hh,.hpp,.ipp,.tpp,.hxx,.def,.inl,.inc}'

/** The files that patterns of a podspec stand for. `inFolder` is the pattern a folder stands for, if it isn't the folder itself. */
export function matching(patterns: string[], { files, folders }: Listing, inFolder?: string, withFolders = false): string[] {
  const all = withFolders ? [...files, ...folders] : files, found = new Set<string>()
  for (const pattern of patterns) {
    if (typeof pattern !== 'string') throw new Error(`it has ${JSON.stringify(pattern)} where a file’s name should be`)
    if (all.includes(pattern)) { found.add(pattern); continue }
    const plain = pattern.replace(/\/$/, ''), isFolder = inFolder && folders.some(one => one.toLowerCase() === plain.toLowerCase())
    const tests = expanded(isFolder ? `${plain}/${inFolder}` : pattern).map(matcher)
    for (const file of all) if (tests.some(test => test(file))) found.add(file)
  }
  return [...found]
}

/** The files of a part for one of its attributes, without those it leaves out. */
function filesFor(part: Podspec[], patterns: string[], listing: Listing, inFolder?: string, withFolders = false): string[] {
  const without = new Set(matching(own(part, 'exclude_files'), listing, '**/*', withFolders))
  return matching(patterns, listing, inFolder, withFolders).filter(file => !without.has(file))
}

/** Folders that Xcode takes as one file, so what is in them isn't there on its own. */
const whole = /^(.*?\.(?:xcassets|xcdatamodeld?|xcmappingmodel|bundle|momd|scnassets|docc|framework|xcframework))(?:\/|$)/i

/** Where the resources end up in the bundle they are for: at its top, or in their language's folder. */
function placed(paths: string[], { files }: Listing): Map<string, string> {
  const found = new Map<string, string>(), chosen = new Set(paths)
  const add = (to: string, file: string) => { if (!found.has(to)) found.set(to, file) }
  const addAll = (folder: string, name: string) => { for (const file of files) if (file.startsWith(`${folder}/`)) add(name + file.slice(folder.length), file) }
  for (const path of paths) {
    const folder = whole.exec(path)?.[1], language = /^(?:.*\/)?([^/]+\.lproj)(\/.*)?$/i.exec(path)
    if (folder) {
      // One made of pictures goes by its path, because two of them can have the same name and both count.
      if (path === folder || !chosen.has(folder)) addAll(folder, folder.endsWith('.xcassets') ? folder : basename(folder))
    } else if (language) language[2] ? add(language[1]! + language[2], path) : addAll(path, language[1]!)
    else if (files.includes(path)) add(basename(path), path)
    // A folder is there as it is, unless what is in it was asked for as well.
    else if (!paths.some(one => one.startsWith(`${path}/`))) addAll(path, basename(path))
  }
  return found
}

/** What is made of a pod's files. The resources have the places they get in the generated package, from its folder. */
export interface PodFiles extends TargetFiles {
  places: Map<string, string>
  /** Resources that are in more than one bundle, with their other places. */
  copies: [string, string][]
  /** What only a finished program for iPhones has: the names of these modules. */
  finished: string[]
}

/** The folder in the generated package for what isn't code. An app has it at its top, as a pod's code looks for it there. */
export const podResources = 'PodResources'

/** Finds the files of a pod's parts in its folder, as `pod install` does. */
export function filesOfPod(folder: string, parts: Podspec[][], isFromWeb: boolean): PodFiles {
  const listing = listingOf(folder, isFromWeb), at = (path: string) => join(folder, path)
  const sources = [...new Set(parts.flatMap(part => filesFor(part, own(part, 'source_files'), listing, sourcesIn)))].sort()
  const loose = new Set(parts.flatMap(part => filesFor(part, own(part, 'resources'), listing, undefined, true)))
  // Some have these among their code.
  for (const file of sources) if (/\.(?:xib|storyboard)$/.test(file)) loose.add(file)
  const bundles = new Map<string, string[]>()
  for (const part of parts) for (const one of own(part, 'resource_bundles')) for (const [name, patterns] of Object.entries(one)) {
    // It becomes the name of a folder.
    if (!name || /[/\\\0]|^\.+$/.test(name)) throw new Error(`“${name}” is no name for a bundle`)
    bundles.set(name, [...bundles.get(name) ?? [], ...filesFor(part, list(patterns), listing, undefined, true)])
  }
  const places = new Map<string, string>(), copies: [string, string][] = []
  for (const [bundle, paths] of [['', [...loose]] as [string, string[]], ...bundles]) for (const [to, path] of placed(paths, listing)) {
    const place = join(folder, podResources, bundle && `${bundle}.bundle`, to)
    if (places.has(at(path))) { copies.push([at(path), place]); continue }
    const model = /^.*?\.xcdatamodeld?(?=\/)/.exec(path)?.[0]
    places.set(at(path), place)
    // A data model is looked at as a whole.
    if (model) places.set(at(model), place.slice(0, place.length - path.length + model.length))
  }
  const kindOf = (file: string) => extname(file).toLowerCase()
  return {
    code: sources.filter(file => kindOf(file) === '.swift' || cSources.has(extname(file))).map(at),
    headers: sources.filter(file => cHeaders.has(kindOf(file))).map(at), shaders: sources.filter(file => kindOf(file) === '.metal').map(at),
    resources: [{ path: at(podResources), rule: 'copy', files: [...places.keys()].filter(file => statSync(file).isFile()) }],
    places, copies, finished: finishedIn(parts, listing),
  }
}

/** The modules of finished programs that parts of a pod bring along. Without a list of files, those whose names the podspec has. */
function finishedIn(parts: Podspec[][], listing?: Listing): string[] {
  const names = parts.flatMap(part => { const patterns = own(part, 'vendored_frameworks'); return listing ? filesFor(part, patterns, listing, undefined, true) : patterns })
  return [...new Set(names.filter(path => typeof path === 'string').map(path => basename(path).replace(/\.(?:xc)?framework$/, '')).filter(name => /^\w+$/.test(name)))]
}

/** What Xcode would call the module of a pod. */
export function moduleNameOfSpec(spec: Podspec, pod: string): string {
  const from = spec.module_name ?? spec.header_dir ?? pod, name = typeof from === 'string' && !spec.module_name ? moduleOfPod(from) : from
  // It becomes the name of a folder.
  if (typeof name !== 'string' || !/^[A-Za-z_]\w*$/.test(name)) throw new Error(`The podspec of ${pod} can’t be used: “${name}” is no name for a module`)
  return name
}

/** Why a pod can't be built, where its podspec is enough to say so. */
export function reasonIn(parts: Podspec[][]): string | undefined {
  const patterns = patternsOf(parts, 'source_files').flatMap(expanded), kinds = patterns.map(one => /\.(\w+|\[\w+\])$/.exec(one)?.[1])
  const isBinary = [...patternsOf(parts, 'vendored_frameworks'), ...patternsOf(parts, 'vendored_libraries')].length > 0
  if (kinds.every(kind => kind && /^(?:h|hpp|hh)$/.test(kind))) return isBinary ? 'only has it as a finished program for iPhones' : kinds.length ? undefined : 'has no code of its own'
  if (kinds.every(kind => kind && /^(?:h|hpp|hh|mm?|pch|\[[hm]+\])$/.test(kind))) return 'has it in Objective-C'
  return undefined
}

/** The settings of a pod's target in Xcode, those that matter to Swift. `version` is the app's, which counts where the pod says none. */
export function settingsOfPod(parts: Podspec[][], version: string | undefined): string[] {
  const all = new Map<string, string>()
  // Parts add to each other's settings.
  for (const spec of new Set(parts.flat())) for (const one of [spec, spec.ios ?? {}]) for (const name of ['xcconfig', 'pod_target_xcconfig']) {
    for (const [key, value] of Object.entries(one[name] ?? {})) all.set(key, [...all.has(key) ? [all.get(key)] : [], ...list(value)].join(' '))
  }
  const root = parts[0]?.[0] ?? {}, said = [...list(root.swift_versions), ...list(root.swift_version)].map(String)
  const versions = said.length ? said : list(root.pushed_with_swift_version ?? version ?? '5').map(String)
  // Where the pod is fine with either, the older one: the browser's frameworks aren't as strict about threads as Apple's.
  const chosen = versions.some(one => Number.parseInt(one) < 6) ? '5' : '6'
  return [...new Set([...settingsFromXcode(withSettings({ SWIFT_VERSION: chosen }, [...all].map(([key, value]): Setting => [key, value]), 'Debug')), '.define("COCOAPODS")'])]
}

/** A pod's Swift, where nothing says that it is a package: the compiler's own word for that is always there. */
export const asPod = (source: string): string => source
  .replace(/^[ \t]*#[ \t]*(?:else)?if\b.*$/gm, line => line.replace(/\bSWIFT_PACKAGE\b/g, 'false'))

const read = (file: string): Podspec => {
  try {
    const spec = JSON.parse(readFileSync(file, 'utf8'))
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new Error('it isn’t a podspec')
    return spec
  } catch (error) { throw new Error(`${basename(file)} can’t be read: ${(error as Error).message}`) }
}

/** The folder of a pod that the Podfile has a path for. */
const pathOf = (podfile: Podfile, pod: Pod) => { const path = resolve(podfile.folder, pod.source!.path!); return /\.podspec(?:\.json)?$/.test(path) ? dirname(path) : path }

/** The podspec of a pod, if it is on this computer. */
export function podspecHere(podfile: Podfile, pod: Pod): Podspec | undefined {
  const { source, list } = pod
  if (!source) return list ? specFromInstalled(podfile, pod) : existsSync(podspecPlace(pod)) ? read(podspecPlace(pod)) : undefined
  const near = source.path === undefined ? undefined : join(pathOf(podfile, pod), `${pod.name}.podspec.json`), kept = keptSpec(podfile, pod.name)
  if (existsSync(kept)) {
    const spec = read(kept)
    // An older `pod install` can have left another version there, with its files in other places.
    if (podfile.isInstalled || spec.version === pod.version) return spec
  }
  return near && existsSync(near) ? read(near) : undefined
}
const keptSpec = ({ folder }: Podfile, name: string) => join(folder, 'Pods/Local Podspecs', `${name}.podspec.json`)

const projects = new WeakMap<Podfile, Map<string, PodTargets | undefined>>()

/**
 * What a podspec would say about a pod from a private list. CocoaPods doesn't keep the podspec of one, but it lists the pod's
 * files in the project it makes for Xcode.
 */
function specFromInstalled(podfile: Podfile, { name, version }: Pod): Podspec | undefined {
  const pods = join(podfile.folder, 'Pods')
  if (!podfile.isInstalled) return undefined
  const known = projects.get(podfile) ?? projects.set(podfile, new Map()).get(podfile)!
  const open = (one: string) => {
    const xcodeproj = join(pods, `${one}.xcodeproj`)
    if (!known.has(one)) known.set(one, existsSync(join(xcodeproj, 'project.pbxproj')) ? podTargetsIn(xcodeproj) : undefined)
    return known.get(one)
  }
  const used = open('Pods')?.usedBy(podfile.app ?? '') ?? []
  // It can also make a project for each.
  for (const one of ['Pods', name]) {
    const target = open(one)?.find(name, join(pods, name), used)
    if (!target) continue
    const { SWIFT_VERSION: swift, ...settings } = target.settings
    return {
      [installed]: true, name, version, module_name: target.module, ...swift ? { swift_versions: [swift] } : {}, source_files: target.sources, resources: target.resources, resource_bundles: target.bundles, vendored_frameworks: target.frameworks,
      pod_target_xcconfig: Object.fromEntries(Object.entries(settings).filter(([key]) => /^SWIFT_|^OTHER_SWIFT_FLAGS$/.test(key))),
    }
  }
  return undefined
}

/** What the modules of the pods are called, as far as this computer knows, and whether that is all there is to know. */
function modulesHere(podfile: Podfile): { names: Set<string>, isCertain: boolean } {
  const names = new Set<string>()
  let isCertain = true
  for (const pod of podfile.pods?.values() ?? []) {
    const spec = podspecHere(podfile, pod)
    if (spec) { for (const name of [moduleNameOfSpec(spec, pod.name), ...finishedIn(partsOf(pod.specs, spec))]) names.add(name); continue }
    // Xcode is told the name here, for a pod that has been installed.
    const map = join(podfile.folder, 'Pods/Target Support Files', pod.name, `${pod.name}.modulemap`), name = existsSync(map) && /\bmodule\s+(\w+)/.exec(readFileSync(map, 'utf8'))?.[1]
    names.add(name || moduleOfPod(pod.name))
    if (!name) isCertain = false
  }
  return { names, isCertain }
}

/** Says of a module whether it can be from one of the pods, without asking anybody. */
export function fromPods(podfile: Podfile): (module: string) => boolean {
  const { names, isCertain } = modulesHere(podfile)
  return module => names.has(module) || !isCertain && !apple.has(module)
}

/** The files of the pods that are in the project itself, by module, as far as they can be read. */
export function podsInProject(podfile: Podfile, root: string): { name: string, folder: string, code: string[] }[] {
  return [...podfile.pods?.values() ?? []].flatMap(pod => {
    const spec = pod.source?.path === undefined ? undefined : podspecHere(podfile, pod), folder = spec && pathOf(podfile, pod)
    if (!folder || !existsSync(folder) || relative(root, folder).startsWith('..')) return []
    const { code } = reading(pod.name, () => filesOfPod(folder, partsOf(pod.specs, spec), false))
    return code.length && code.every(file => extname(file) === '.swift') ? [{ name: moduleNameOfSpec(spec, pod.name), folder, code }] : []
  })
}

/** Finds the pods an app needs, on disk or on the web. */
export class Pods {
  readonly #podfile: Podfile
  readonly #version: string | undefined
  readonly #specs = new Map<string, Promise<Podspec>>()
  readonly #open = new Map<string, Promise<Package | { reason: string }>>()
  /** `version` is the app's version of Swift. */
  constructor(podfile: Podfile, version?: string) {
    this.#podfile = podfile
    this.#version = version
  }

  #spec(pod: Pod): Promise<Podspec> {
    const known = this.#specs.get(pod.name)
    if (known) return known
    const spec = this.#findSpec(pod)
    this.#specs.set(pod.name, spec)
    return spec
  }

  async #findSpec(pod: Pod): Promise<Podspec> {
    const here = podspecHere(this.#podfile, pod)
    if (here) return here
    const { name, source, list } = pod
    if (source && existsSync(keptSpec(this.#podfile, name))) throw new Error(`The Pods folder has another version of ${name} than Podfile.lock. Run “pod install” once.`)
    if (source) throw new Error(`The podspec of ${name} is in Ruby, which can’t be read here. Run “pod install” once and keep the Pods folder: it has the podspec in a form that can.`)
    if (list) {
      throw new Error(`The pod ${name} is from a list of its own (${publicUrl(list)}), and only pods from CocoaPods’ public list can be downloaded. ${this.#podfile.isInstalled
        ? 'The Pods folder doesn’t say which files it has either. Give it a :git or :path in the Podfile, and run “pod install” again.' : 'Run “pod install” once and keep the Pods folder.'}`)
    }
    return read(await fetchPodspec(pod))
  }

  /**
   * The pod that has a module, as seen from the app or from a pod that uses it. Most have the name of their module, so those
   * that look like it go first, and the others may not have to be asked. With a reason instead, if it may be in one that can't be
   * read.
   */
  async find(module: string, from?: Pod): Promise<Pod | { reason: string } | undefined> {
    const pods = this.#podfile.pods!, seen = new Set<string>()
    const reach = (pod: Pod) => pod.needs.forEach(name => { const next = pods.get(name); if (next && !seen.has(name)) { seen.add(name); reach(next) } })
    if (from) reach(from)
    const short = (name: string) => name.toLowerCase().replace(/[^a-z0-9]|swift|ios/g, '')
    const likeness = ({ name }: Pod) => (moduleOfPod(name) === module ? 0 : short(name) === short(module) ? 1 : short(name).includes(short(module)) || short(module).includes(short(name)) ? 2 : 3)
    const candidates = [...pods.values()].filter(pod => !from || seen.has(pod.name)).map(pod => ({ pod, likeness: likeness(pod) })).sort((a, b) => a.likeness - b.likeness)
    let problem: { reason: string } | undefined
    // What it brings along as a finished program is its own.
    if (from && finishedIn(partsOf(from.specs, await this.#spec(from))).includes(module)) return from
    for (const { pod, likeness } of candidates) {
      // Nobody asks whether a pod has Apple's own frameworks, unless it has the name of one.
      if (likeness && (available.has(module) || apple.has(module))) break
      const replacement = replacementFor(pod, this.#podfile)
      if (replacement) {
        if ((replacement === 'ported' ? [pod.name] : replacement).includes(module)) return pod
        continue
      }
      try {
        const spec = await this.#spec(pod)
        if (moduleNameOfSpec(spec, pod.name) === module || finishedIn(partsOf(pod.specs, spec)).includes(module)) return pod
      } catch (error) {
        if (likeness < 2) throw error
        problem ??= { reason: `it may be in the pod ${pod.name}. ${(error as Error).message.replace(/\.$/, '')}` }
      }
    }
    return problem
  }

  /** A pod with its files as a package with one target, or why it can't be built. */
  open(pod: Pod): Promise<Package | { reason: string }> {
    const known = this.#open.get(pod.name) ?? this.#read(pod)
    this.#open.set(pod.name, known)
    return known
  }

  async #read(pod: Pod): Promise<Package | { reason: string }> {
    const spec = await this.#spec(pod), name = moduleNameOfSpec(spec, pod.name)
    const { parts, reason, settings } = reading(pod.name, () => { const parts = partsOf(pod.specs, spec); return { parts, reason: reasonIn(parts), settings: settingsOfPod(parts, this.#version) } })
    if (reason) return { reason }
    const { folder, pin } = await this.#folder(pod, spec), files = reading(pod.name, () => filesOfPod(folder, parts, !!pin))
    return {
      folder, identity: pod.name, traits: new Set(), ...pin ? { pin } : {}, pod: { ...files, lock: pod, settings },
      dump: {
        name: pod.name, toolsVersion: { _version: '5.9' }, swiftLanguageVersions: null, dependencies: [], products: [{ name, targets: [name] }],
        targets: [{ name, type: 'regular', exclude: [], settings: [], resources: [], dependencies: [] }],
      },
    }
  }

  /** Where a pod's files are. What is in the project itself has no pin. */
  async #folder(pod: Pod, spec: Podspec): Promise<{ folder: string, pin?: Pin }> {
    const { folder: around, isInstalled } = this.#podfile, { source = {}, checkout = {} } = pod
    if (source.path !== undefined) {
      const folder = pathOf(this.#podfile, pod)
      if (!existsSync(folder)) throw new Error(`The pod ${pod.name} isn’t at ${source.path}, where the Podfile says it is.`)
      return { folder }
    }
    // Where the Podfile has an address, it is that of whoever builds this. Else it is what some podspec says.
    const from: Record<string, any> = source.git || source.http ? { ...source, ...checkout } : spec.source ?? {}, isOwn = from !== spec.source || !!pod.source
    const url = String(from.git ?? from.http ?? spec.homepage ?? ''), installed = join(around, 'Pods', pod.name)
    const pin = { identity: pod.name, url, version: pod.version }
    if (isInstalled && existsSync(installed)) return { folder: installed, pin: { ...pin, revision: pod.checksum ?? '' } }
    if (!from.git && !from.http) throw new Error(`The pod ${pod.name} is kept in a way that can’t be downloaded here (${Object.keys(from).join(', ') || 'its podspec has no source'}). Run “pod install” once and keep the Pods folder.`)
    const address = isOwn ? url.startsWith('.') ? resolve(around, url) : httpsOf(url) : httpsOf(url)
    if (!isOwn && !address.startsWith('https://')) throw new Error(`The podspec of ${pod.name} has an address that isn’t https (${publicUrl(url)}), so it isn’t downloaded.`)
    if (from.http) return { folder: await fetchArchive(pod.name, pod.version, { ...from, url: address }), pin: { ...pin, revision: createHash('sha256').update(address).digest('hex') } }
    const revision = String(from.commit ?? await commitOf(pod.name, address, from))
    if (!/^[0-9a-f]{7,64}$/.test(revision)) throw new Error(`The pod ${pod.name} is at ${revision}, which is no commit.`)
    // Several pods can be from one repository.
    return { folder: await fetchPackage({ ...pin, identity: identityOf(address), url: address, revision }, { called: pod.name, submodules: String(from.submodules) === 'true' }), pin: { ...pin, revision } }
  }
}
