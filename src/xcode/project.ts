import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, normalize, relative, sep } from 'node:path'
import { type Dict, parsePbxproj, type Value } from './pbxproj.ts'

export interface AppTarget {
  name: string
  /** Paths relative to the project folder, sorted. */
  sources: string[]
  resources: string[]
  /** Package products the target links. */
  products: string[]
  localPackages: string[]
  remotePackages: string[]
  settings: Record<string, string>
}

const text = (value: Value | undefined): string | undefined => (typeof value === 'string' ? value : undefined)
const list = (value: Value | undefined): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
const dict = (value: Value | undefined): Dict =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {}

/** Folders Xcode treats as one file. */
const bundles = new Set(['.xcassets', '.xcdatamodeld', '.bundle', '.scnassets', '.lproj', '.icon'])
const compiled = new Set(['.swift', '.m', '.mm', '.c', '.cpp', '.metal'])
const ignored = new Set(['.h', '.plist', '.entitlements', '.xcconfig', '.md'])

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

  const settingsOf = (configurationList: Value | undefined): Record<string, string> => {
    const all = list(object(configurationList).buildConfigurations).map(object)
    const chosen = all.find(item => item.name === configuration) ?? all[0]
    return Object.fromEntries(Object.entries(dict(chosen?.buildSettings))
      .map(([key, value]) => [key, Array.isArray(value) ? list(value).join(' ') : text(value) ?? '']))
  }
  const shared = settingsOf(main.buildConfigurationList)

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
    .map(item => text(item.repositoryURL) ?? '').sort()

  return list(main.targets).flatMap(id => {
    const target = object(id)
    if (target.productType !== 'com.apple.product-type.application') return []
    const settings = { ...shared, ...settingsOf(target.buildConfigurationList) }
    const platforms = settings.SUPPORTED_PLATFORMS ?? settings.SDKROOT ?? 'iphoneos'
    if (!/iphone|auto/.test(platforms)) return []

    const files = new Set<string>()
    for (const phase of list(target.buildPhases).map(object)) {
      if (phase.isa !== 'PBXSourcesBuildPhase' && phase.isa !== 'PBXResourcesBuildPhase') continue
      for (const entry of list(phase.files).map(object)) {
        const reference = text(entry.fileRef) ?? ''
        // A localized file is a group with one child per language.
        const children = list(object(reference).children)
        for (const one of children.length ? children : [reference]) {
          const path = paths.get(one)
          if (path) filesUnder(path).forEach(file => files.add(file))
        }
      }
    }
    const owned = list(target.fileSystemSynchronizedGroups)
    for (const group of synchronized) {
      const folder = paths.get(group)
      if (!folder) continue
      const exceptions = list(object(group).exceptions).map(object)
        .filter(item => item.isa === 'PBXFileSystemSynchronizedBuildFileExceptionSet' && item.target === id)
        .flatMap(item => list(item.membershipExceptions)).map(path => join(folder, path))
      const isException = (file: string) => exceptions.some(path => file === path || file.startsWith(path + sep))
      // For the folder's own targets the exceptions are left out, for any other target they are what is added.
      const isMember = owned.includes(group)
      for (const file of filesUnder(folder)) if (isException(file) !== isMember) files.add(file)
    }

    const all = [...files].map(file => relative(root, file)).sort()
    return [{
      name: text(target.name) ?? '',
      sources: all.filter(file => compiled.has(extname(file))),
      resources: all.filter(file => !compiled.has(extname(file)) && !ignored.has(extname(file))),
      products: list(target.packageProductDependencies).map(item => text(object(item).productName) ?? '').sort(),
      localPackages, remotePackages, settings,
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
