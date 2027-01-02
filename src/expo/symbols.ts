import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { type ExpoProject, isSkipped } from './project.ts'

/** Icons by the names of SF Symbols. `icons` has what surrounds a drawing, and the rest of it. */
export interface SymbolTable { icons: Record<string, [box: string, container: string, rest: string]>, symbols: Record<string, string> }

/** Those that our own controls draw, and one for a name that there is no icon for. */
const always = ['square.dashed', 'checkmark', 'chevron.right', 'chevron.left', 'chevron.down', 'chevron.up', 'chevron.up.chevron.down', 'xmark', 'xmark.circle.fill', 'magnifyingglass', 'ellipsis',
  'plus', 'minus', 'minus.circle.fill', 'line.3.horizontal', 'square.and.arrow.up', 'location', 'location.fill', 'circle', 'square',
  'trash', 'checkmark.circle.fill', 'book', 'person.crop.circle', 'square.and.arrow.down', 'star', 'clock', 'list.number']

/**
 * The symbols that code can ask for, by the texts in it. `${name}.fill` is that ending for every name it has, and `'chevron.' + side`
 * every name that starts so. One without an icon gets that of the longest part of its name: `heart.text.square` is a heart.
 */
export function symbolsIn(texts: Iterable<string>, table: SymbolTable): string[] {
  const found = new Set(always), endings = new Set(['.fill'])
  for (const text of texts) {
    for (const [, , whole] of text.matchAll(/(["'`])([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)\1/g)) {
      let name = whole!
      while (!Object.hasOwn(table.symbols, name) && name.includes('.')) name = name.slice(0, name.lastIndexOf('.'))
      if (Object.hasOwn(table.symbols, name)) found.add(name)
    }
    for (const [, start, end] of text.matchAll(/["'`]((?:[a-z0-9]+\.)+)(?:["']|\$\{\w[^}`]*\}((?:\.[a-z]+)*)`)/g)) for (const name of Object.keys(table.symbols)) if (name.startsWith(start!) && name.endsWith(end ?? '')) found.add(name)
    for (const [, one, other] of text.matchAll(/\}((?:\.[a-z]+)+)`|["']((?:\.[a-z]+)+)["']/g)) endings.add((one ?? other)!)
  }
  for (const name of [...found]) for (const ending of endings) if (Object.hasOwn(table.symbols, name + ending)) found.add(name + ending)
  return [...found].filter(name => Object.hasOwn(table.symbols, name)).sort()
}

/** The module with only those icons. */
export function symbolModule(names: string[], { icons, symbols }: SymbolTable): string {
  const own = Object.fromEntries(names.map(name => [name, symbols[name]!]))
  const drawn = [...new Set(Object.values(own).map(one => one.split('|')[0]!))].sort()
  return `export const symbols = ${JSON.stringify(own)}\nexport const icons = ${JSON.stringify(Object.fromEntries(drawn.map(name => [name, icons[name]])))}\n`
}

/** The text of every file that can have a name of a symbol in it: code and data, but not lists of packages. */
export function* textsIn(folder: string, project: Pick<ExpoProject, 'root' | 'whole'>): Generator<string> {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.name.startsWith('.') || isSkipped(path, project)) continue
    if (entry.isDirectory()) yield* textsIn(path, project)
    else if (entry.isFile() && /^\.(?:[cm]?[jt]sx?|json)$/.test(extname(entry.name)) && !/^(?:package(?:-lock)?|tsconfig)\.json$/.test(entry.name) && statSync(path).size < 2e6) yield readFileSync(path, 'utf8')
  }
}
