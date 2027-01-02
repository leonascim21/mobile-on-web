import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, normalize, relative, resolve, sep } from 'node:path'
import { type Dict, parsePbxproj, type Value } from './pbxproj.ts'
import { identityOf } from './pins.ts'
import { everySetting, expand, moduleNameOf, readXcconfig, type Setting, withSettings } from './settings.ts'

export interface AppTarget {
  name: string
  /** Paths relative to the project folder, sorted. */
  sources: string[]
  resources: string[]
  /** Package products the target links. */
  products: string[]
  /** Those of them that come from a package on the web, with that package's name for SwiftPM. */
  webProducts: { name: string, identity: string }[]
  localPackages: string[]
  /** The packages from the web that the project names, with the versions it takes as Package.swift says it. */
  remotePackages: { url: string, requirement: string }[]
  settings: Record<string, string>
  /** The Info.plist the project names, if it does. */
  infoFile?: string
  /** Modules that other targets of the project make: its frameworks and libraries. */
  otherModules: string[]
  /** What runs while it is built, as it is written. */
  scripts: string[]
}

const text = (value: Value | undefined): string | undefined => (typeof value === 'string' ? value : undefined)
const list = (value: Value | undefined): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
const dict = (value: Value | undefined): Dict =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}

/** What versions of a package a project takes, as Package.swift says it. */
export function requirementOf(requirement: Dict): string {
  const { kind, minimumVersion, maximumVersion, version, branch, revision } = Object.fromEntries(Object.entries(requirement).map(([key, value]) => [key, JSON.stringify(text(value) ?? '')]))
  switch (kind) {
    case '"branch"': return `branch: ${branch}`
    case '"revision"': return `revision: ${revision}`
    case '"exactVersion"': return `exact: ${version}`
    case '"versionRange"': return `${minimumVersion}..<${maximumVersion}`
    case '"upToNextMinorVersion"': return `.upToNextMinor(from: ${minimumVersion})`
    default: return `from: ${minimumVersion}`
  }
}

/** Folders Xcode treats as one file. */
const bundles = new Set(['.xcassets', '.xcdatamodeld', '.xcdatamodel', '.xcmappingmodel', '.momd', '.mlpackage', '.mlmodelc', '.bundle', '.scnassets', '.lproj', '.icon'])
export const compiled = new Set(['.swift', '.m', '.mm', '.c', '.cpp', '.metal'])
const ignored = new Set(['.h', '.entitlements', '.xcconfig'])

/** Whether a platform filter, as Xcode's build phases have them, lets something into the iPhone app. */
const isForPhone = (filter: Value | undefined): boolean => !filter?.length || filter === 'ios' || list(filter).includes('ios')

function filesUnder(path: string): string[] {
  if (!existsSync(path)) return []
  if (!statSync(path).isDirectory() || bundles.has(extname(path))) return [path]
  return readdirSync(path).filter(name => !name.startsWith('.')).flatMap(name => filesUnder(join(path, name)))
}

/** An `.xcodeproj` with where its files are and what the settings of its targets come to. */
function openProject(xcodeproj: string, configuration = 'Debug') {
  const root = dirname(xcodeproj)
  const project = parsePbxproj(readFileSync(join(xcodeproj, 'project.pbxproj'), 'utf8'))
  const objects = dict(project.objects)
  const object = (id: Value | undefined): Dict => dict(objects[text(id) ?? ''])
  const main = object(project.rootObject)

  // Where each file and folder reference is on disk: groups add their own path to their parent's.
  const paths = new Map<string, string>()
  const place = (id: string, parent: string) => {
    const item = object(id)
    const own = text(item.path) ?? ''
    const path = text(item.sourceTree) === 'SOURCE_ROOT' ? join(root, own) : join(parent, own)
    if (paths.has(id)) return
    paths.set(id, path)
    for (const child of list(item.children)) place(child, path)
  }
  place(text(main.mainGroup) ?? '', join(root, text(main.projectDirPath) ?? ''))

  const settingsOf = (configurationList: Value | undefined, before: Record<string, string>): Record<string, string> => {
    const all = list(object(configurationList).buildConfigurations).map(object)
    // A project can have several of a kind, such as "Release Staging".
    const chosen = all.find(item => item.name === configuration) ?? all.find(item => text(item.name)?.startsWith(configuration)) ?? all[0] ?? {}
    // An .xcconfig file is in the project itself, or somewhere in a folder that is.
    const anchor = paths.get(text(chosen.baseConfigurationReferenceAnchor) ?? '')
    const file = anchor ? join(anchor, text(chosen.baseConfigurationReferenceRelativePath) ?? '') : paths.get(text(chosen.baseConfigurationReference) ?? '')
    const own = Object.entries(dict(chosen.buildSettings))
      .map(([key, value]): Setting => [key, Array.isArray(value) ? list(value).join(' ') : text(value) ?? ''])
      // One with a condition wins over the one without.
      .sort(([a], [b]) => Number(a.includes('[')) - Number(b.includes('[')))
    // Another setting can have its name in it, such as the place of an Info.plist.
    return withSettings({ ...before, CONFIGURATION: text(chosen.name) ?? configuration }, [...file ? readXcconfig(file) : [], ...own], text(chosen.name) ?? configuration)
  }
  // Xcode takes these two from the project itself.
  const shared = settingsOf(main.buildConfigurationList, { PROJECT_NAME: basename(xcodeproj, '.xcodeproj'), DEVELOPMENT_LANGUAGE: text(main.developmentRegion) ?? 'en' })
  const targetSettings = (target: Dict): Record<string, string> => {
    const settings = settingsOf(target.buildConfigurationList, shared), all = everySetting(text(target.name) ?? '', settings)
    return Object.fromEntries(Object.entries(settings).map(([name, value]) => [name, expand(value, all)]))
  }

  return { root, objects, object, main, paths, targetSettings }
}

/** The files a target compiles or takes along. A localized file is a group with one child per language. */
const filesIn = (target: Dict, object: (id: Value | undefined) => Dict): string[] => list(target.buildPhases).map(object)
  .filter(phase => phase.isa === 'PBXSourcesBuildPhase' || phase.isa === 'PBXResourcesBuildPhase').flatMap(phase => list(phase.files).map(object))
  .filter(entry => isForPhone(entry.platformFilter) && isForPhone(entry.platformFilters)).map(entry => text(entry.fileRef) ?? '')
  .flatMap(reference => object(reference).isa === 'PBXVariantGroup' ? list(object(reference).children) : [reference])

/** The iOS app targets of an `.xcodeproj`, with the files each one builds. */
export function readAppTargets(xcodeproj: string, configuration = 'Debug'): AppTarget[] {
  const { root, objects, object, main, paths, targetSettings } = openProject(xcodeproj, configuration)
  const synchronized = Object.entries(objects)
    .filter(([, item]) => dict(item).isa === 'PBXFileSystemSynchronizedRootGroup').map(([id]) => id)

  const references = Object.values(objects).map(dict)
  const localPackages = references.filter(item => item.isa === 'XCLocalSwiftPackageReference')
    .map(item => normalize(text(item.relativePath) ?? '')).sort()
  // Before Xcode 15 a local package was a plain folder reference.
  for (const [id, path] of paths) {
    if (object(id).isa === 'PBXFileReference' && existsSync(join(path, 'Package.swift'))) {
      const found = relative(root, path)
      if (!localPackages.includes(found)) localPackages.push(found)
    }
  }
  const remotePackages = references.filter(item => item.isa === 'XCRemoteSwiftPackageReference')
    .map(item => ({ url: text(item.repositoryURL) ?? '', requirement: requirementOf(dict(item.requirement)) }))
    .sort((a, b) => (a.url < b.url ? -1 : 1))

  const otherModules = list(main.targets).map(object)
    .filter(target => /^com\.apple\.product-type\.(?:framework|library)\b/.test(text(target.productType) ?? ''))
    .map(target => moduleNameOf(text(target.name) ?? '', targetSettings(target)))

  return list(main.targets).flatMap(id => {
    const target = object(id)
    if (target.productType !== 'com.apple.product-type.application') return []
    const name = text(target.name) ?? '', settings = targetSettings(target)
    const platforms = settings.SUPPORTED_PLATFORMS ?? settings.SDKROOT ?? 'iphoneos'
    if (!/iphone|auto/.test(platforms)) return []

    const infoFile = settings.INFOPLIST_FILE && relative(root, resolve(root, expand(settings.INFOPLIST_FILE, { SRCROOT: root, PROJECT_DIR: root })))

    const files = new Set<string>()
    for (const one of filesIn(target, object)) {
      const path = paths.get(one)
      // A folder reference is in the app as the folder it is, and nothing in it is compiled.
      if (path && object(one).lastKnownFileType === 'folder' && existsSync(path)) files.add(path)
      else if (path) filesUnder(path).forEach(file => files.add(file))
    }
    const owned = list(target.fileSystemSynchronizedGroups)
    for (const group of synchronized) {
      const folder = paths.get(group)
      if (!folder) continue
      const sets = list(object(group).exceptions).map(object)
        .filter(item => item.isa === 'PBXFileSystemSynchronizedBuildFileExceptionSet' && item.target === id)
      const isIn = (file: string, paths: string[]) => paths.some(path => file === path || file.startsWith(path + sep))
      const exceptions = sets.flatMap(item => list(item.membershipExceptions)).map(path => join(folder, path))
      const elsewhere = sets.flatMap(item => Object.entries(dict(item.platformFiltersByRelativePath)))
        .filter(([, filter]) => !isForPhone(filter)).map(([path]) => join(folder, path))
      // For the folder's own targets the exceptions are left out, for any other target they are what is added.
      const isMember = owned.includes(group)
      const whole = list(object(group).explicitFolders).map(path => join(folder, path))
      for (const file of filesUnder(folder)) {
        if (isIn(file, exceptions) !== isMember && !isIn(file, elsewhere)) files.add(whole.find(path => file.startsWith(path + sep)) ?? file)
      }
    }

    const all = [...files].map(file => relative(root, file)).sort()
    // A package can be for another system only, such as the Mac an app also runs on.
    const elsewhere = new Set(list(target.buildPhases).map(object).filter(phase => phase.isa === 'PBXFrameworksBuildPhase').flatMap(phase => list(phase.files).map(object))
      .filter(entry => !isForPhone(entry.platformFilter) || !isForPhone(entry.platformFilters)).map(entry => text(entry.productRef)))
    const products = list(target.packageProductDependencies).filter(id => !elsewhere.has(id)).map(object)
    const namesOf = (items: Dict[]) => items.map(item => text(item.productName) ?? '').sort()
    return [{
      name,
      sources: all.filter(file => compiled.has(extname(file))),
      resources: all.filter(file => !compiled.has(extname(file)) && !ignored.has(extname(file)) && file !== infoFile && basename(file) !== 'Info.plist'),
      products: namesOf(products), webProducts: products.filter(item => object(item.package).isa === 'XCRemoteSwiftPackageReference')
        .map(item => ({ name: text(item.productName) ?? '', identity: identityOf(text(object(item.package).repositoryURL) ?? '') })).sort((a, b) => (a.name < b.name ? -1 : 1)),
      scripts: list(target.buildPhases).map(object).filter(phase => phase.isa === 'PBXShellScriptBuildPhase').map(phase => text(phase.shellScript) ?? ''),
      localPackages, remotePackages, settings, otherModules, ...(infoFile ? { infoFile } : {}),
    }]
  })
}

/** What CocoaPods wrote down about a pod it has installed. The paths are from the pod's folder. */
export interface PodTarget {
  module: string
  settings: Record<string, string>
  sources: string[]
  resources: string[]
  bundles: Record<string, string[]>
  /** Finished programs that come with it. */
  frameworks: string[]
}

/** What the project that CocoaPods makes of all pods says about them. */
export interface PodTargets {
  /** The names of the targets that an app of the project is built with. */
  usedBy(app: string): string[]
  /** The pod in `folder`, as it is among the targets that are `used`. */
  find(name: string, folder: string, used: string[]): PodTarget | undefined
}

export function podTargetsIn(xcodeproj: string): PodTargets {
  const { objects, object, main, paths, targetSettings } = openProject(xcodeproj)
  const targets = list(main.targets).map(object), groups = Object.entries(objects).filter(([, item]) => dict(item).isa === 'PBXGroup')
  const usedBy = (app: string) => {
    // An app in an abstract target has the name of that in front.
    const target = targets.find(one => one.name === `Pods-${app}`) ?? targets.find(one => /^Pods-/.test(text(one.name) ?? '') && text(one.name)!.endsWith(`-${app}`))
    // A target in another project is only there by its name.
    return list(target?.dependencies).map(object).map(one => text(object(one.target).name) ?? text(one.name) ?? '')
  }
  const find = (name: string, folder: string, used: string[]) => {
    const inside = (ids: string[]) => [...new Set(ids.map(id => relative(folder, paths.get(id) ?? '')))].filter(path => path && path.split(sep)[0] !== '..').sort()
    // One that targets of the project use in different ways has a target for each, with more behind the name: `Kit-iOS15.0`,
    // `Kit-library` or `Kit-Core-Extra`. Another pod can be called like that too, but has no files in this one's folder.
    const [target] = targets.filter(one => (one.name === name || text(one.name)?.startsWith(`${name}-`)) && one.productType !== 'com.apple.product-type.bundle')
      .map(one => ({ one, isOwn: one.name === name, files: inside(filesIn(one, object)).length, isForPhone: !/^(?:macosx|appletv|watch|xr)/.test(targetSettings(one).SDKROOT ?? '') }))
      .filter(({ isOwn, files }) => isOwn || files)
      .sort((a, b) => Number(used.includes(text(b.one.name)!)) - Number(used.includes(text(a.one.name)!)) || Number(!!b.files) - Number(!!a.files)
        || Number(b.isForPhone) - Number(a.isForPhone) || b.files - a.files || Number(b.isOwn) - Number(a.isOwn)).map(({ one }) => one)
    if (!target) return undefined
    const bundles = list(target.dependencies).map(id => object(object(id).target)).filter(one => one.productType === 'com.apple.product-type.bundle')
      .map(one => [text(one.productName) ?? '', inside(filesIn(one, object))] as const)
    const bundled = new Set(bundles.flatMap(([, files]) => files))
    // Only a framework has its loose resources in the target. Those of a library are copied by a script of the app.
    const grouped = groups.filter(([, item]) => dict(item).name === 'Resources').flatMap(([, item]) => list(dict(item).children))
    const settings = targetSettings(target), files = inside(filesIn(target, object)), sources = files.filter(file => compiled.has(extname(file)) || /\.(?:cc|cxx|s)$/i.test(file))
    return {
      module: moduleNameOf(text(target.name)!, settings), settings, sources,
      resources: [...new Set([...files.filter(file => !sources.includes(file)), ...inside(grouped).filter(file => !bundled.has(file))])],
      bundles: Object.fromEntries(bundles), frameworks: inside([...paths.keys()]).filter(path => /\.(?:xc)?framework$/.test(path)),
    }
  }
  return { usedBy, find }
}

/** The projects in a folder: those at the top, or else those below it. */
export function findXcodeprojs(folder: string): string[] {
  const skipped = new Set(['node_modules', 'Pods', 'Carthage', 'DerivedData', 'build'])
  const look = (path: string, depth: number): string[] => {
    const names = readdirSync(path, { withFileTypes: true }).filter(entry => entry.isDirectory())
    const here = names.filter(entry => entry.name.endsWith('.xcodeproj')).map(entry => join(path, entry.name)).sort()
    if (here.length || depth === 0) return here
    return names.filter(entry => !entry.name.startsWith('.') && !skipped.has(entry.name)).sort((a, b) => a.name < b.name ? -1 : 1)
      .flatMap(entry => look(join(path, entry.name), depth - 1))
  }
  return look(folder, 2)
}

/** Finds the project in a folder: the one at the top, or else the only one below it. */
export function findXcodeproj(folder: string): string | undefined {
  const found = findXcodeprojs(folder)
  if (found.length > 1) {
    throw new Error(`More than one Xcode project here: ${found.map(path => basename(path)).join(', ')}. Point at the folder of the one you want.`)
  }
  return found[0]
}
