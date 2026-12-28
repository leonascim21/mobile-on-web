import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { blank } from '../swift.ts'

export interface PackageTarget { name: string, path: string, dependencies: string[] }

/** The text between the bracket at `open` and the one that closes it. */
function inside(masked: string, open: number): [number, number] {
  let depth = 0
  for (let i = open; i < masked.length; i++) {
    if ('([{'.includes(masked[i]!)) depth++
    else if (')]}'.includes(masked[i]!) && --depth === 0) return [open + 1, i]
  }
  throw new Error('Package.swift has a bracket that is never closed')
}

/**
 * The targets behind the given products of a local package, dependencies included. This reads the
 * manifest as text, which is enough to say what an app uses. Building needs SwiftPM's own answer.
 */
export function targetsFor(folder: string, products: string[]): PackageTarget[] {
  const source = readFileSync(join(folder, 'Package.swift'), 'utf8')
  const masked = blank(source)
  const names = (from: number, to: number) => [...source.slice(from, to).matchAll(/"([^"\\]+)"/g)].map(match => match[1]!)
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
  for (const match of masked.matchAll(/\.(library|target)\s*\(/g)) {
    const [from, to] = inside(masked, match.index + match[0].length - 1)
    const name = string('name', from, to)
    if (!name) continue
    if (match[1] === 'library') libraries.set(name, argument('targets', from, to))
    else if (!targets.has(name)) {
      const path = string('path', from, to) ?? join('Sources', name)
      // `.target(name: "X")` is also how one target names another as a dependency.
      if (existsSync(join(folder, path))) targets.set(name, { name, path, dependencies: argument('dependencies', from, to) })
    }
  }
  const found = new Map<string, PackageTarget>()
  const add = (name: string) => {
    const target = targets.get(name)
    if (!target || found.has(name)) return
    found.set(name, target)
    target.dependencies.forEach(add)
  }
  products.flatMap(product => libraries.get(product) ?? []).forEach(add)
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
}
