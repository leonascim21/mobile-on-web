import { basename } from 'node:path'
import { blank } from '../swift.ts'
import { decode, forms, isObject, pick, specifier } from '../texts.ts'
import { compiledLines } from './conditions.ts'
import type { Source } from './modules.ts'
import { asOnPhone, asOnWeb } from './source.ts'

const ours = 'MobileOnWeb/Texts.swift'

/** The code of a module that is compiled, without comments and texts. */
function codeIn({ files, settings, platform }: Pick<Source, 'files' | 'settings' | 'platform'>): string {
  const flags = new Set(['SWIFT_PACKAGE', ...settings.flatMap(one => /^\.define\("(\w+)"\)$/.exec(one)?.[1] ?? [])])
  return [...files].flatMap(([name, content]) => {
    if (typeof content !== 'string' || !name.endsWith('.swift') || name === ours) return []
    const lines = blank((platform === 'web' ? asOnWeb : asOnPhone)(content)).split('\n'), isCompiled = compiledLines(lines, flags, () => true)
    return lines.filter((_, index) => isCompiled[index] !== false)
  }).join('\n')
}

/** What is between the braces of the extensions of a type. */
function extensionsOf(type: string, code: string): string {
  return [...code.matchAll(new RegExp(`\\bextension\\s+(?:Foundation\\.)?${type}\\s*(?:where\\b[^{]*)?\\{`, 'g'))].map(match => {
    const start = match.index + match[0].length
    let end = start
    for (let depth = 1; depth && end < code.length; end++) depth += code[end] === '{' ? 1 : code[end] === '}' ? -1 : 0
    return code.slice(start, end)
  }).join('\n')
}
/** Code without what is in its braces: the members of a type without those of the types in it. */
function outermost(body: string): string {
  let depth = 0
  return body.replace(/[{}]|[^{}]+/g, part => (part === '{' ? (depth++ ? '' : '{') : part === '}' ? (--depth ? '' : '}') : depth ? '' : part))
}
const declares = (body: string, name: string) => new RegExp(`\\bstatic\\s+(?:\\w+(?:\\(\\w+\\))?\\s+)*(?:let|var|func)\\s+\`?${name}\\b`).test(outermost(body))

/** A text as Swift code has it. */
const literal = (text: string) => text.replace(/["\\]/g, '\\$&').replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, char => `\\u{${char.charCodeAt(0).toString(16)}}`)

const keywords = /^(?:as|associatedtype|break|case|catch|class|continue|default|defer|deinit|do|else|enum|extension|fallthrough|false|fileprivate|for|func|guard|if|import|in|init|inout|internal|is|let|nil|operator|private|protocol|public|repeat|rethrows|return|self|static|struct|subscript|super|switch|throw|throws|true|try|typealias|var|where|while)$/
const named = (name: string) => (keywords.test(name) ? `\`${name}\`` : name)

const types: [RegExp, string][] = [[/@$/, 'String'], [/[dDi]$/, 'Int'], [/[uUxXoO]$/, 'UInt'], [/[aAeEfFgG]$/, 'Double']]
interface Argument { type: string, label?: string }

/** One text of a catalog as what Xcode 26 makes of it: a property, or a function if something is filled in. */
function symbolFor(name: string, key: string, table: string, bundle: string, source: unknown): string | undefined {
  const localization = isObject(source) ? source : {}
  const substitutions = isObject(localization.substitutions) ? localization.substitutions : {}
  let node: any = localization
  while (isObject(node?.variations?.device)) node = pick(node.variations.device)
  const plural = node?.variations?.plural, texts: string[] = (isObject(plural) ? [...forms].reverse().map(form => plural[form]) : [node]).map(one => one?.stringUnit?.value).filter(one => typeof one === 'string')
  if (!texts.length) texts.push(key)
  const found = new Map<number, Argument>()
  let isInOrder = true
  const fill = (text: string, isShown: boolean) => {
    let next = 1, last = 0, out = '', end = 0
    text = text.replaceAll('%arg', '%lld')
    for (const match of text.matchAll(specifier)) {
      out += literal(text.slice(end, match.index))
      end = match.index + match[0].length
      if (match[0] === '%%') { out += '%'; continue }
      const [, position, part, ownLabel, flags = '', spec = ''] = match, inside = part === undefined ? undefined : substitutions[part]
      const number = position ? Number(position) : next++, at: number = inside?.argNum ?? number
      const type = types.find(([kind]) => kind.test(part === undefined ? spec : inside?.formatSpecifier ?? 'lld'))?.[1]
      if (!type) throw new Error('not a type')
      const label = found.get(at)?.label ?? ownLabel ?? part
      found.set(at, { type: found.get(at)?.type ?? type, ...label ? { label } : {} })
      if (isShown && at !== ++last) isInOrder = false
      out += `\\(${named(label ?? `arg${at}`)}${flags ? `, specifier: "%${flags}${spec}"` : ''})`
    }
    return out + literal(text.slice(end))
  }
  try {
    let value = fill(texts[0]!, true)
    for (const text of texts.slice(1)) fill(text, false)
    if (!found.size) value = literal(texts[0]!)
    const all = [...found].sort(([a], [b]) => a - b), shown = all.map(([at, { label }]) => `\\(${named(label ?? `arg${at}`)}`)
    if (all.some(([at], index) => at !== index + 1)) return undefined
    // The values are counted as they come here. The text itself is found in the catalog.
    if (!isInOrder || shown.some(one => !value.includes(one))) value = shown.map(one => `${one})`).join(' ')
    const what = all.length ? `func ${named(name)}(${all.map(([at, { type, label }]) => `${label ?? `_ arg${at}`}: ${type}`).join(', ')}) ->` : `var ${named(name)}:`
    return `nonisolated static ${what} LocalizedStringResource { LocalizedStringResource("${literal(key)}", defaultValue: "${value}", table: "${literal(table)}", bundle: ${bundle}) }`
  } catch {
    return undefined
  }
}

const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

/**
 * What Xcode 26 writes for the keys of string catalogs that were added by hand: `Text(.homeTitle)` for `home.title`, and
 * `.Settings.title` for one in Settings.xcstrings. Only those the code uses are here, spelled as they are there.
 */
export function catalogSymbols(catalogs: { path: string, bytes: Uint8Array }[], code: string, bundle: string): string {
  const own = extensionsOf('LocalizedStringResource', code), used = new Map<string, Set<string>>()
  const note = (key: string, name: string) => used.set(key, (used.get(key) ?? new Set()).add(name))
  for (const [, before, name] of code.matchAll(/(?:\.([A-Z]\w*))?\.([\p{Ll}_][\p{L}\p{N}_]*)/gu)) {
    note(letters(name!), name!)
    if (before) note(`${letters(before)}.${letters(name!)}`, `${before}.${name}`)
  }
  const tables = new Map<string, string[]>()
  for (const { path, bytes } of catalogs) {
    let catalog: any
    try { catalog = JSON.parse(decode(bytes)) } catch { continue } // The report has it from the texts themselves.
    const table = basename(path, '.xcstrings'), isMain = table === 'Localizable'
    for (const [key, entry] of Object.entries<any>(isObject(catalog?.strings) ? catalog.strings : {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (entry?.extractionState !== 'manual' || !letters(key)) continue
      for (const place of used.get(isMain ? letters(key) : `${letters(table)}.${letters(key)}`) ?? []) {
        const [type, name] = isMain ? ['', place] : place.split('.') as [string, string]
        const lines = tables.get(type) ?? []
        if (declares(own, name) && isMain || lines.some(line => new RegExp(` \`?${name}\`?[(:]`).test(line))) continue
        const line = symbolFor(name, key, table, bundle, entry.localizations?.[catalog.sourceLanguage])
        if (line) tables.set(type, [...lines, line])
      }
    }
  }
  if (!tables.size) return ''
  return ['extension LocalizedStringResource {', ...[...tables].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([type, lines]) =>
    (type ? [`    enum ${type} {`, ...lines.map(line => `        ${line}`), '    }'] : lines.map(line => `    ${line}`))), '}'].join('\n') + '\n'
}

/** The parts of a module about its texts that Xcode writes: the names for its bundle, and those of its catalogs. */
export function bringTexts(module: Source, catalogs: { path: string, bytes: Uint8Array }[]): void {
  if (!catalogs.length && ![...module.files.values()].some(text => typeof text === 'string' && text.includes('module'))) return
  const code = codeIn(module), hasBundle = module.resources.length > 0, asksForModule = /\bBundle\s*\.\s*module\b|[(,:=?]\s*\.module\b/.test(code)
  const out: string[] = []
  if (hasBundle && asksForModule && !declares(extensionsOf('LocalizedStringResource\\.BundleDescription', code), 'module')) {
    out.push('extension LocalizedStringResource.BundleDescription {\n    nonisolated static var module: Self { .atURL(Bundle.module.bundleURL) }\n}\n')
  }
  // Swift's package manager only writes this one for a module with files, and names for an app's own count as a package's.
  if (!hasBundle && asksForModule && !declares(extensionsOf('Bundle', code), 'module')) out.push('extension Bundle {\n    nonisolated static var module: Bundle { .main }\n}\n')
  const symbols = catalogSymbols(catalogs, code, hasBundle ? '.atURL(Bundle.module.bundleURL)' : '.main')
  if (symbols) out.push(symbols)
  if (out.length) module.files.set(ours, `import Foundation\n\n${out.join('\n')}`)
}
