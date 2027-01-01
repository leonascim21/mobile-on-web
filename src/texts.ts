import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import type { Source } from './generate/modules.ts'
import { type Json, readPlists } from './xcode/info.ts'
import type { AppTarget } from './xcode/project.ts'

export const forms = ['zero', 'one', 'two', 'few', 'many', 'other'] as const
/** A part of a text that depends on a number: the one at `arg` of what is filled in, written with the specifier `spec`. */
export type Part = { arg?: number, spec: string, other: string } & { [form in typeof forms[number]]?: string }
/** A text with parts names them as `%1$#@name@`. Everything in it and in its parts is numbered. */
export type Entry = string | { text: string, parts: Record<string, Part> }
/** By language, table and key. The language of a file that is in no `.lproj` folder is ''. */
export type Tables = Map<string, Map<string, Map<string, Entry>>>

export interface TextFile { path: string, bytes: Uint8Array }

/** The texts of the app, whose name is '', or of a `.bundle` in it, which has its folder's name. */
export interface TextBundle {
  name: string
  development: string
  /** Its languages, also those that only have pictures. */
  languages: string[]
  tables: Tables
}

/** What the page has to know about the texts, for manifest.js. */
export interface TextsInfo {
  development: string
  bundles: Record<string, string[]>
  /** The development languages of bundles that have another one than the app. */
  developments: Record<string, string>
  /** Where the texts of each language are. */
  files: Record<string, string>
}

export const isText = /\.(?:xcstrings|strings|stringsdict)$/
/** Whether a folder in an app has texts of its own. `Settings.bundle` is for the Settings app. */
export const isTextBundle = (path: string) => extname(path) === '.bundle' && basename(path) !== 'Settings.bundle'
const base = 'Base'

const inOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const sorted = <T>(items: Iterable<[string, T]>) => [...items].sort(([a], [b]) => inOrder(a, b))
export const isObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** What folders for languages were called before they had codes. */
const oldNames: Record<string, string> = { English: 'en', French: 'fr', German: 'de', Italian: 'it', Japanese: 'ja', Spanish: 'es', Dutch: 'nl', Korean: 'ko', Portuguese: 'pt' }
export const codeOf = (language: string) => oldNames[language] ?? language

/** The language of a file by its `.lproj` folder, or '' without one. The catalogs of storyboards are in one called `mul`, for all of them. */
export const languageOf = (path: string): string => {
  const language = codeOf(/^(?:.*\/)?([^/]+)\.lproj(?:\/|$)/.exec(path)?.[1] ?? '')
  return language === 'mul' ? '' : language
}

/** Whether a text can be the name of a language. It becomes the name of a file, and a catalog can say anything. */
const isLanguage = (text: string) => /^\w+(?:-\w+)*$/.test(text)

/** Two names of one language: `pt_BR` and `pt-br`, `no` and `nb`. */
export const sameLanguage = (a: string, b: string) => plain(a) === plain(b)
const oldCodes: Record<string, string> = { no: 'nb', iw: 'he', in: 'id', ji: 'yi' }
const plain = (language: string) => language.replaceAll('_', '-').toLowerCase().replace(/^[a-z]+/, code => oldCodes[code] ?? code)
/** Chinese by its script: the one of a region is only written in one of them. */
const scripted = (language: string) => plain(language).replace(/^zh-(?:cn|sg)$/, 'zh-hans').replace(/^zh-(?:tw|hk|mo)$/, 'zh-hant')
/** Whether one of them is the other, or the other in one region or script. */
const isClose = (a: string, b: string) => {
  const [one, other] = [scripted(a), scripted(b)]
  return one === other || one.startsWith(`${other}-`) || other.startsWith(`${one}-`)
}

/** Gives the language folders in a demo with an old name, like `English.lproj`, the one the texts are written to. */
export function renameLanguages(out: string): void {
  // The innermost come first, so that a path that is still to come stays right.
  for (const path of readdirSync(out, { recursive: true, encoding: 'utf8' }).filter(path => extname(path) === '.lproj').sort().reverse()) {
    const name = `${codeOf(basename(path, '.lproj'))}.lproj`, from = join(out, path), to = join(out, dirname(path), name)
    if (name === basename(path)) continue
    cpSync(from, to, { recursive: true, force: false })
    rmSync(from, { recursive: true })
  }
}

export function decode(bytes: Uint8Array): string {
  const [first, second, third] = bytes
  if (first === 0xFF && second === 0xFE) return new TextDecoder('utf-16le').decode(bytes)
  if (first === 0xFE && second === 0xFF) return new TextDecoder('utf-16be').decode(bytes)
  if (bytes.length > 1 && bytes.length % 2 === 0 && (first === 0) !== (second === 0) && third !== undefined) return new TextDecoder(first === 0 ? 'utf-16be' : 'utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('it is neither UTF-8 nor UTF-16')
  }
}

const escapes: Record<string, string> = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }

/** Reads `"key" = "text";` lines. Files that are property lists are for `readPlists`. */
export function readStrings(bytes: Uint8Array): Map<string, string> {
  const text = decode(bytes), found = new Map<string, string>()
  let i = 0
  const wrong = (what: string) => new Error(`line ${text.slice(0, i).split('\n').length} ${what}`)
  const skip = () => {
    for (;;) {
      const gap = /(?:[\s\u200B\uFEFF]+|\/\/[^\n\r\u2028\u2029]*)+/y
      gap.lastIndex = i
      if (gap.test(text)) i = gap.lastIndex
      if (!text.startsWith('/*', i)) return
      const end = text.indexOf('*/', i + 2)
      if (end < 0) throw wrong('starts a comment that doesn’t end')
      i = end + 2
    }
  }
  const word = (): string => {
    const quote = text[i]
    if (quote !== '"' && quote !== "'") {
      const bare = /[\w$/:.-]+/y
      bare.lastIndex = i
      const match = bare.exec(text)
      if (!match) throw wrong(i < text.length ? `has ${JSON.stringify(text[i])} where a text should be` : 'ends in the middle of a text')
      i = bare.lastIndex
      return match[0]
    }
    const start = i++
    let out = ''
    for (;;) {
      if (i >= text.length) { i = start; throw wrong('starts a text that doesn’t end') }
      const char = text[i++]!
      if (char === quote) return out
      if (char !== '\\') { out += char; continue }
      const code = /[Uu]([\dA-Fa-f]{1,4})|([0-7]{1,3})/y
      code.lastIndex = i
      const match = code.exec(text)
      if (match) {
        out += String.fromCharCode(match[1] ? Number.parseInt(match[1], 16) : Number.parseInt(match[2]!, 8))
        i = code.lastIndex
      } else {
        const next = text[i++] ?? ''
        out += escapes[next] ?? next
      }
    }
  }
  skip()
  // The whole list can be in braces.
  const isInBraces = text[i] === '{'
  if (isInBraces) i++
  for (skip(); i < text.length && !(isInBraces && text[i] === '}'); skip()) {
    const key = word()
    skip()
    let value = key
    if (text[i] === '=') {
      i++
      skip()
      value = word()
      skip()
    }
    if (text[i] !== ';') throw wrong('has no ; after a text')
    i++
    found.set(key, value)
  }
  return found
}

/** What is filled into a text: `%@`, `%2$lld`, `%(name)@`, a part as `%#@name@`, or `%%`, which is none. */
export const specifier = /%(?:%|(?:(\d+)\$)?(?:#@([^@]*)@|(?:\((\w+)\))?([-+0#']*\d*(?:\.\d+)?)((?:hh?|ll?|[qLztj])?[@dDiuUxXoOfFeEgGaAcCsSp])))/g
const isInteger = (spec: string) => /[dDiuUxXoO]$/.test(spec)

/** Numbers what is filled into a text, as a phone counts it: from `first` on, except where there is a number already. */
function numbered(text: string, first: number, seen: (name: string, at: number) => number = (_, at) => at): string {
  let next = first
  return text.replace(specifier, (whole, at: string | undefined, name: string | undefined, _: string, flags: string, spec: string) => {
    if (whole === '%%') return whole
    const number = at ? Number(at) : next++
    return name === undefined ? `%${number}$${flags}${spec}` : `%${seen(name, number)}$#@${name}@`
  })
}

/** Puts a text and its parts together. Parts that nothing names are left out, and what names no part is an error. */
function withParts(text: string, parts: Record<string, Part>): Entry {
  const used: Record<string, Part> = {}
  const see = (isInside: boolean) => (name: string, at: number): number => {
    const part = Object.hasOwn(parts, name) ? parts[name]! : undefined
    if (!part) throw new Error(`the part ${name} isn’t there`)
    const number = part.arg ?? at
    if (!Object.hasOwn(used, name)) {
      const { arg: _, spec, ...rest } = part
      // In here first, as parts can name each other.
      const own: Part = { ...isInside ? {} : { arg: number }, spec, other: '' }
      Object.defineProperty(used, name, { value: own, enumerable: true, configurable: true })
      // The text of a catalog as a whole counts from 1. A part counts from the number it is about.
      for (const form of forms) if (rest[form] !== undefined) own[form] = numbered(rest[form]!.replaceAll('%arg', `%${number}$${spec}`), name === '' ? 1 : number, see(true))
    } else if (!isInside) used[name]!.arg ??= number
    return number
  }
  const result = numbered(text, 1, see(false))
  return Object.keys(used).length ? { text: result, parts: Object.fromEntries(sorted(Object.entries(used))) } : text
}

export const pick = (forms: Record<string, unknown>) => forms.iphone ?? forms.other ?? Object.values(forms)[0]
/** The text for the most room there can be. */
const widest = (widths: Record<string, unknown>) => Object.entries(widths).sort(([a], [b]) => Number(b) - Number(a))[0]?.[1]

/** One text of a `.stringsdict`. */
function entryOf(value: unknown): Entry {
  if (typeof value === 'string') return value
  if (!isObject(value)) throw new Error('it isn’t a text')
  if (isObject(value.NSStringDeviceSpecificRuleType)) return entryOf(pick(value.NSStringDeviceSpecificRuleType))
  if (isObject(value.NSStringVariableWidthRuleType)) return entryOf(widest(value.NSStringVariableWidthRuleType))
  const text = value.NSStringLocalizedFormatKey
  if (typeof text !== 'string') throw new Error('it has no NSStringLocalizedFormatKey')
  const parts: Record<string, Part> = {}
  for (const [name, rule] of Object.entries(value)) {
    if (!isObject(rule)) continue
    const kept = Object.fromEntries(forms.filter(form => typeof rule[form] === 'string').map(form => [form, rule[form] as string]))
    const other = kept.other ?? Object.values(kept).at(-1)
    if (other !== undefined) parts[name] = { spec: String(rule.NSStringFormatValueTypeKey || 'd').replace(/^%/, ''), ...kept, other }
  }
  return withParts(text, parts)
}

/** One language of a text in a catalog, or nothing if it isn't translated. */
function entryIn(key: string, localization: Record<string, any>, isSource: boolean): Entry | undefined {
  // `%(name)lld` only names what is filled in for Xcode.
  const textOf = (unit: unknown) => (isObject(unit) && typeof unit.value === 'string' && (isSource || unit.state !== 'new') ? unit.value.replace(/%(\d+\$)?\(\w+\)(?=[-+0#']*[\d.]*(?:hh?|ll?|[qLztj])?[@a-z])/gi, '%$1') : undefined)
  const read = (node: unknown): string | Omit<Part, 'spec'> | undefined => {
    if (!isObject(node)) return undefined
    const { device, plural, width } = isObject(node.variations) ? node.variations : {}
    if (isObject(device)) return read(pick(device))
    if (isObject(width)) return read(widest(width))
    if (!isObject(plural)) return textOf(node.stringUnit)
    const kept = Object.fromEntries(forms.map(form => [form, textOf(plural[form]?.stringUnit)]).filter(([, text]) => text !== undefined)) as Record<string, string>
    const other = kept.other ?? Object.values(kept).at(-1)
    return other === undefined ? undefined : { ...kept, other }
  }
  const parts: Record<string, Part> = {}
  for (const [name, one] of Object.entries(isObject(localization.substitutions) ? localization.substitutions : {})) {
    const found = read(one)
    if (found !== undefined) parts[name] = { spec: one.formatSpecifier ?? 'lld', ...Number.isInteger(one.argNum) ? { arg: one.argNum } : {}, ...typeof found === 'string' ? { other: found } : found }
  }
  const whole = read(localization)
  if (whole === undefined || typeof whole === 'string') return whole === undefined ? undefined : withParts(whole, parts)
  // It goes by the first whole number, which not every form has to name.
  for (const text of [whole.other, key, ...Object.values(whole)] as string[]) {
    let next = 1
    for (const [all, at, name, , , spec] of text.matchAll(specifier)) {
      if (all === '%%') continue
      const arg = at ? Number(at) : next++
      if (name === undefined && isInteger(spec!)) return withParts('%#@@', { ...parts, '': { ...whole, arg, spec: spec! } })
    }
  }
  return withParts('%#@@', { ...parts, '': { ...whole, arg: 1, spec: 'lld' } })
}

const isPlist = (bytes: Uint8Array) => /^(?:bplist|(?:\xEF\xBB\xBF|\xFF\xFE|\xFE\xFF)?\s*<(?:\?xml|!DOCTYPE|!--|plist))/i.test(Buffer.from(bytes.subarray(0, 120)).toString('latin1').replaceAll('\0', ''))

/** The table of a language, which is made if it isn't there. */
const tableIn = (tables: Tables, language: string, name: string): Map<string, Entry> => {
  const own = tables.get(language) ?? new Map<string, Map<string, Entry>>()
  const table = own.get(name) ?? new Map<string, Entry>()
  tables.set(language, own.set(name, table))
  return table
}

/**
 * Reads the texts of one bundle. In one table, a text for numbers wins over a plain one, and a catalog over both. What can't
 * be read is left out and said in `problems`.
 */
export async function readTexts(files: TextFile[], development: string): Promise<{ tables: Tables, source?: string, problems: string[] }> {
  const tables: Tables = new Map(), problems: string[] = [], kinds = ['.strings', '.stringsdict', '.xcstrings']
  const inTurn = [...files].sort((a, b) => kinds.indexOf(extname(a.path)) - kinds.indexOf(extname(b.path)) || inOrder(a.path, b.path))
  let source: string | undefined
  const lists = inTurn.filter(({ path, bytes }) => path.endsWith('.stringsdict') || path.endsWith('.strings') && isPlist(bytes))
  const read = new Map((await readPlists(lists.map(({ bytes }) => bytes))).map((result, index) => [lists[index], result]))
  for (const file of inTurn) {
    const name = basename(file.path, extname(file.path))
    const lost = (what: string, error: unknown) => problems.push(`${what} of \`${file.path}\` are missing: ${(error as Error).message}.`)
    try {
      if (file.path.endsWith('.xcstrings')) {
        const catalog = JSON.parse(decode(file.bytes))
        if (!isObject(catalog) || !isObject(catalog.strings)) throw new Error('it isn’t a string catalog')
        const own = typeof catalog.sourceLanguage === 'string' ? catalog.sourceLanguage : development
        if (!isLanguage(own)) throw new Error(`${JSON.stringify(own)} is no language`)
        source ??= own
        // Texts that are their own keys aren't in there, but the language is.
        tableIn(tables, own, name)
        const wrong: string[] = []
        for (const [key, entry] of Object.entries(catalog.strings)) {
          for (const [language, one] of Object.entries(isObject(entry) && isObject(entry.localizations) ? entry.localizations : {})) {
            if (!isObject(one)) continue
            try {
              if (!isLanguage(language)) throw new Error('which is no language')
              const found = entryIn(key, one, language === own)
              if (found !== undefined) tableIn(tables, language, name).set(key, found)
            } catch (error) {
              wrong.push(`${JSON.stringify(key)} in ${language}, ${(error as Error).message}`)
            }
          }
        }
        if (wrong.length) lost('Some texts', new Error(some(wrong)))
        continue
      }
      const language = languageOf(file.path), list = read.get(file)
      if (list?.error) throw new Error(list.error)
      if (list && !isObject(list.value)) throw new Error('it isn’t a list of texts with keys')
      if (list) {
        const wrong: string[] = []
        for (const [key, value] of Object.entries(list.value as Record<string, Json>)) {
          try {
            tableIn(tables, language, name).set(key, entryOf(value))
          } catch (error) {
            wrong.push(`${JSON.stringify(key)}, ${(error as Error).message}`)
          }
        }
        if (wrong.length) lost('Some texts', new Error(some(wrong)))
      } else for (const [key, value] of readStrings(file.bytes)) tableIn(tables, language, name).set(key, value)
    } catch (error) {
      lost('The texts', error)
    }
  }
  return { tables, ...source === undefined ? {} : { source }, problems }
}

const some = (items: string[]) => items.slice(0, 3).join('; ') + (items.length > 3 ? `; and ${items.length - 3} more` : '')

/** The languages of a bundle: those that have texts, those of its other `.lproj` folders, and the one it is made in. */
const languagesIn = (tables: Tables, development: string, others: string[] = []): string[] =>
  [...new Set([development, ...tables.keys(), ...others])].filter(language => language !== '' && language !== base).sort(inOrder)

/** All texts of an app, those of its packages and of the `.bundle` folders in it, each on its own. The app's come first. */
export async function textsOf(folder: string, { resources, settings }: Pick<AppTarget, 'resources' | 'settings'>, modules: Pick<Source, 'name' | 'files' | 'from' | 'platform' | 'defaultLocalization' | 'isPod'>[], info: Record<string, Json> = {}): Promise<{ bundles: TextBundle[], problems: string[] }> {
  const read = (path: string): TextFile => ({ path, bytes: readFileSync(join(folder, path)) })
  const inside = (path: string) => readdirSync(join(folder, path), { recursive: true, encoding: 'utf8' }).filter(name => isText.test(name)).map(name => join(path, name))
  const region = info.CFBundleDevelopmentRegion, problems: string[] = []
  const development = codeOf(typeof region === 'string' && region || settings.DEVELOPMENT_LANGUAGE || 'en')
  const app = await readTexts(resources.flatMap(path => isText.test(path) ? [path] : extname(path) === '.lproj' ? inside(path) : []).map(read), development)
  const languages = languagesIn(app.tables, development, resources.map(languageOf))
  problems.push(...app.problems)
  const bundles: TextBundle[] = [{ name: '', development, languages, tables: app.tables }]
  const add = async (name: string, files: TextFile[], own?: string, isFromWeb = false) => {
    if (!files.length) return
    const { tables, source, problems: found } = await readTexts(files, own ?? development), main = own ?? source ?? development
    // Some packages come in 40 languages. A demo only ever shows those of the app.
    const kept = isFromWeb ? new Map([...tables].filter(([language]) => ['', base, main].includes(language) || languages.some(one => isClose(one, language)))) : tables
    problems.push(...found)
    bundles.push({ name, development: main, languages: languagesIn(kept, main), tables: kept })
  }
  for (const path of resources.filter(isTextBundle)) await add(basename(path, '.bundle'), inside(path).map(read))
  for (const { name, files, from, platform, defaultLocalization, isPod } of modules) {
    if (isPod) {
      const all = [...files].filter(([path]) => isText.test(path)).map(([path, content]): TextFile => ({ path: path.split(sep).join('/'), bytes: Buffer.from(content as Uint8Array) }))
      const bundleOf = ({ path }: TextFile) => /\/([^/]+)\.bundle\//.exec(path)?.[1]
      for (const bundle of new Set(all.map(bundleOf))) if (bundle) await add(bundle, all.filter(file => bundleOf(file) === bundle), undefined, !!from)
      // Without a bundle they are among the app's own, which come first.
      const { tables, problems: found } = await readTexts(all.filter(file => !bundleOf(file)), development), taken = new Set([...app.tables.values()].flatMap(own => [...own.keys()]))
      problems.push(...found)
      for (const [language, own] of tables) {
        const near = ['', base, development].includes(language) ? language : languages.find(one => sameLanguage(one, language))
        if (near !== undefined) for (const [table, entries] of own) if (!taken.has(table)) for (const [key, entry] of entries) tableIn(app.tables, near, table).set(key, entry)
      }
      continue
    }
    if (platform !== 'computer') await add(`Demo_${name}`, [...files].filter(([path]) => isText.test(path)).map(([path, content]) => ({ path: path.split(sep).join('/'), bytes: Buffer.from(content as Uint8Array) })), defaultLocalization && isLanguage(defaultLocalization) ? defaultLocalization : undefined, !!from)
  }
  return { bundles, problems }
}

/** What an app is called in its texts, in the first of these languages that says it, or else in the one it is made in. */
export function nameIn({ tables, development }: TextBundle, language?: string): string | undefined {
  for (const one of [language ?? development, development, base, '']) {
    const name = tables.get(one)?.get('InfoPlist')?.get('CFBundleDisplayName')
    if (typeof name === 'string' && name) return name
  }
  return undefined
}

const asXml = (text: string) => text.replace(/[^\t\n\u0020-\uFFFF]|[&<>]/g, char => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\r': '&#13;' } as Record<string, string>)[char] ?? ''))
type Plist = string | { [key: string]: Plist }
const xml = (value: Plist, indent = ''): string => typeof value === 'string' ? `<string>${asXml(value)}</string>`
  : `<dict>\n${Object.entries(value).map(([key, one]) => `${indent}\t<key>${asXml(key)}</key>\n${indent}\t${xml(one, `${indent}\t`)}\n`).join('')}${indent}</dict>`
const plist = (value: Plist) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${xml(value)}\n</plist>\n`

/** A text as a `.stringsdict` has it. There every part needs a name. */
function asRule({ text, parts }: Exclude<Entry, string>): Plist {
  const named = (one: string) => one.replaceAll('$#@@', '$#@value@')
  return {
    NSStringLocalizedFormatKey: named(text),
    ...Object.fromEntries(Object.entries(parts).map(([name, { arg: _, spec, ...rest }]) => [name || 'value', {
      NSStringFormatSpecTypeKey: 'NSStringPluralRuleType', NSStringFormatValueTypeKey: spec, ...Object.fromEntries(Object.entries(rest).map(([form, one]) => [form, named(one as string)])),
    }])),
  }
}

/** Where the page finds the texts. A host can leave out folders whose names start with `_` or `.`, as GitHub Pages does. */
export const pageTexts = 'page-texts'

/**
 * Writes the texts twice. The page loads those of one language from `page-texts`, all bundles together. Code that opens a
 * language's folder itself finds property lists there, as in an app on a phone.
 */
export function writeTexts(out: string, bundles: TextBundle[]): TextsInfo {
  const write = (path: string, text: string) => {
    if (!resolve(out, path).startsWith(resolve(out) + sep)) throw new Error(`Texts would be written outside the demo: ${path}`)
    mkdirSync(dirname(join(out, path)), { recursive: true })
    writeFileSync(join(out, path), text)
  }
  const pages = new Map<string, Map<string, Record<string, Record<string, Entry>>>>()
  for (const { name, development, tables } of [...bundles].sort((a, b) => inOrder(a.name, b.name))) {
    for (const [language, own] of sorted(tables)) for (const [table, entries] of sorted(own)) {
      const file = join(name && `${name}.bundle`, language && `${language}.lproj`, table), all = sorted(entries)
      const texts = all.filter((one): one is [string, string] => typeof one[1] === 'string'), rules = all.filter((one): one is [string, Exclude<Entry, string>] => typeof one[1] !== 'string')
      if (texts.length) write(`${file}.strings`, plist(Object.fromEntries(texts)))
      if (rules.length) write(`${file}.stringsdict`, plist(Object.fromEntries(rules.map(([key, entry]) => [key, asRule(entry)]))))
    }
    // The development language has what no language was given for, unless there is a table of its own.
    const whole = new Map([...tables].filter(([language]) => language !== '' && language !== base))
    const main = new Map([...tables.get('') ?? [], ...tables.get(base) ?? [], ...tables.get(development) ?? []])
    if (main.size) whole.set(development, main)
    for (const [language, own] of whole) {
      const page = pages.get(language) ?? new Map()
      pages.set(language, page.set(name, Object.fromEntries(sorted(own).map(([table, entries]) => [table, Object.fromEntries(sorted(entries))]))))
    }
  }
  const files = sorted(pages).map(([language, page]) => {
    const text = JSON.stringify(Object.fromEntries(page)), file = `${pageTexts}/${language}-${createHash('sha256').update(text).digest('hex').slice(0, 8)}.json`
    write(file, text)
    return [language, file]
  })
  const main = bundles.find(({ name }) => name === '')!.development
  return {
    development: main, bundles: Object.fromEntries(bundles.map(({ name, languages }) => [name, languages])),
    developments: Object.fromEntries(bundles.filter(({ development }) => development !== main).map(({ name, development }) => [name, development])),
    files: Object.fromEntries(files),
  }
}
