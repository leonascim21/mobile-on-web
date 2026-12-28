import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { blank } from '../swift.ts'

export interface PackageTarget {
  name: string
  folder: string
  dependencies: string[]
  /** Paths in the folder that aren't compiled: resources, and what the manifest excludes. */
  skipped: string[]
}

/** The text between the bracket at `open` and the one that closes it. */
function inside(masked: string, open: number): [number, number] {
  let depth = 0
  for (let i = open; i < masked.length; i++) {
    if ('([{'.includes(masked[i]!)) depth++
    else if (')]}'.includes(masked[i]!) && --depth === 0) return [open + 1, i]
  }
  throw new Error('Package.swift has a bracket that is never closed')
}

interface Manifest { targets: Map<string, PackageTarget>, libraries: Map<string, string[]>, packages: string[] }

function readManifest(folder: string): Manifest {
  const source = readFileSync(join(folder, 'Package.swift'), 'utf8')
  const masked = blank(source)
  const names = (from: number, to: number) =>
    [...source.slice(from, to).replace(/\bpackage\s*:\s*"[^"]*"/g, '').matchAll(/"([^"\\]+)"/g)].map(match => match[1]!)
  const argument = (label: string, from: number, to: number): string[] => {
    const at = masked.slice(from, to).search(new RegExp(`\\b${label}\\s*:\\s*\\[`))
    if (at < 0) return []
    const [start, end] = inside(masked, masked.indexOf('[', from + at))
    return names(start, end)
  }
  const string = (label: string, from: number, to: number) =>
    new RegExp(`\\b${label}\\s*:\\s*"([^"]+)"`).exec(source.slice(from, to))?.[1]

  const targets = new Map<string, PackageTarget>()
  const libraries = new Map<string, string[]>()
  const packages: string[] = []
  for (const match of masked.matchAll(/\.(library|target|package)\s*\(/g)) {
    const [from, to] = inside(masked, match.index + match[0].length - 1)
    if (match[1] === 'package') {
      const path = string('path', from, to)
      if (path) packages.push(resolve(folder, path))
      continue
    }
    const name = string('name', from, to)
    if (!name) continue
    if (match[1] === 'library') libraries.set(name, argument('targets', from, to))
    else {
      const path = string('path', from, to), dependencies = argument('dependencies', from, to)
      const skipped = [...argument('exclude', from, to), ...argument('resources', from, to)], own = join(folder, path ?? join('Sources', name))
      // `.target(name: "X")` is also how one target names another as a dependency, before or after X itself.
      if (targets.has(name) && !path && !dependencies.length && !skipped.length) continue
      if (existsSync(own)) targets.set(name, { name, folder: own, dependencies, skipped })
    }
  }
  return { targets, libraries, packages }
}

/**
 * The targets behind the given products of local packages, dependencies included, and the products
 * that weren't found. This reads the manifests as text, which is enough to say what an app uses.
 * Building needs SwiftPM's own answer.
 */
export function targetsFor(folders: string[], products: string[]): { targets: PackageTarget[], unknown: string[] } {
  const manifests = new Map<string, Manifest>()
  const visit = (folder: string) => {
    if (manifests.has(folder)) return
    const manifest = readManifest(folder)
    manifests.set(folder, manifest)
    manifest.packages.filter(path => existsSync(join(path, 'Package.swift'))).forEach(visit)
  }
  folders.forEach(folder => visit(resolve(folder)))

  const found = new Set<PackageTarget>()
  const addProduct = (name: string): boolean => {
    const owner = [...manifests.values()].find(one => one.libraries.has(name))
    const targets = owner?.libraries.get(name)!.map(target => owner.targets.get(target)) ?? []
    targets.forEach(target => target && addTarget(owner!, target))
    // A library can be written out while its targets are made by code.
    return targets.length > 0 && !targets.includes(undefined)
  }
  const addTarget = (owner: Manifest, target: PackageTarget) => {
    if (found.has(target)) return
    found.add(target)
    for (const name of target.dependencies) {
      const other = owner.targets.get(name)
      if (other) addTarget(owner, other)
      else addProduct(name)
    }
  }
  const unknown = products.filter(product => !addProduct(product))
  return { targets: [...found].sort((a, b) => (a.name < b.name ? -1 : 1)), unknown }
}
