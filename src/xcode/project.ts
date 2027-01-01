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

/** The iOS app targets of an `.xcodeproj`, with the files each one builds. */
export function readAppTargets(xcodeproj: string, configuration = 'Debug'): AppTarget[] {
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
    const chosen = all.find(item => item.name === configuration) ?? all[0] ?? {}
    // An .xcconfig file is in the project itself, or somewhere in a folder that is.
    const anchor = paths.get(text(chosen.baseConfigurationReferenceAnchor) ?? '')
    const file = anchor ? join(anchor, text(chosen.baseConfigurationReferenceRelativePath) ?? '') : paths.get(text(chosen.baseConfigurationReference) ?? '')
    const own = Object.entries(dict(chosen.buildSettings))
      .map(([key, value]): Setting => [key, Array.isArray(value) ? list(value).join(' ') : text(value) ?? ''])
      // One with a condition wins over the one without.
      .sort(([a], [b]) => Number(a.includes('[')) - Number(b.includes('[')))
    return withSettings(before, [...file ? readXcconfig(file) : [], ...own], text(chosen.name) ?? configuration)
  }
  // Xcode takes these two from the project itself.
  const shared = settingsOf(main.buildConfigurationList, { PROJECT_NAME: basename(xcodeproj, '.xcodeproj'), DEVELOPMENT_LANGUAGE: text(main.developmentRegion) ?? 'en' })
  const targetSettings = (target: Dict): Record<string, string> => {
    const settings = settingsOf(target.buildConfigurationList, shared), all = everySetting(text(target.name) ?? '', settings)
    return Object.fromEntries(Object.entries(settings).map(([name, value]) => [name, expand(value, all)]))
  }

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
    for (const phase of list(target.buildPhases).map(object)) {
      if (phase.isa !== 'PBXSourcesBuildPhase' && phase.isa !== 'PBXResourcesBuildPhase') continue
      for (const entry of list(phase.files).map(object)) {
        if (!isForPhone(entry.platformFilter) || !isForPhone(entry.platformFilters)) continue
        const reference = text(entry.fileRef) ?? ''
        // A localized file is a group with one child per language. A data model is a group too, with its versions.
        for (const one of object(reference).isa === 'PBXVariantGroup' ? list(object(reference).children) : [reference]) {
          const path = paths.get(one)
          // A folder reference is in the app as the folder it is, and nothing in it is compiled.
          if (path && object(one).lastKnownFileType === 'folder' && existsSync(path)) files.add(path)
          else if (path) filesUnder(path).forEach(file => files.add(file))
        }
      }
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
      localPackages, remotePackages, settings, otherModules, ...(infoFile ? { infoFile } : {}),
    }]
  })
}

/** Finds the project in a folder: the one at the top, or else the only one below it. */
export function findXcodeproj(folder: string): string | undefined {
  const skipped = new Set(['node_modules', 'Pods', 'Carthage', 'DerivedData', 'build'])
  const look = (path: string, depth: number): string[] => {
    const names = readdirSync(path, { withFileTypes: true }).filter(entry => entry.isDirectory())
    const here = names.filter(entry => entry.name.endsWith('.xcodeproj')).map(entry => join(path, entry.name)).sort()
    if (here.length || depth === 0) return here
    return names.filter(entry => !entry.name.startsWith('.') && !skipped.has(entry.name)).sort((a, b) => a.name < b.name ? -1 : 1)
      .flatMap(entry => look(join(path, entry.name), depth - 1))
  }
  const found = look(folder, 2)
  if (found.length > 1) {
    throw new Error(`More than one Xcode project here: ${found.map(path => basename(path)).join(', ')}. Point at the folder of the one you want.`)
  }
  return found[0]
}
