import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import type { Json } from '../xcode/info.ts'
import { codeIn, type ExpoProject, withoutComments } from './project.ts'

/** What JavaScript gets from a function of a native module that isn't there: at once, later, or something to listen to. */
export interface Answer { how: 'now' | 'later' | 'listen', value?: Json }

/** Something of the app's own native code that its JavaScript can use: a module, or a view it can show. */
export interface NativeModule {
  name: string
  isView?: true
  /** Where it is, from the project's folder. */
  file: string
  line: number
  /** Its constants that are written out in the code. */
  constants: Record<string, Json>
  /** Its functions. Without any, all that is known is its name. */
  answers: Record<string, Answer>
}

/** Files with native code below a folder, without those of CocoaPods and what was built. */
export function nativeCode(folder: string): string[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap(entry => {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) return /^(?:Pods|build|DerivedData|node_modules)$|\.(?:xcodeproj|xcworkspace|xcassets)$|Tests$/.test(entry.name) ? [] : nativeCode(path)
    return entry.isFile() && /^\.(?:swift|mm?)$/.test(extname(entry.name)) ? [path] : []
  })
}

/** Code as it is in the App Store: without what is only for debugging, and every line where it was. */
export const released = (text: string) => text.replace(/^([ \t]*#if[ \t]+(!?)[ \t]*(?:\(?DEBUG\)?|defined\(DEBUG\))[ \t]*\n)([^#]*(?:#(?!if|else|elif|endif)[^#]*)*)(?:(#else[^\n]*\n)([^#]*(?:#(?!if|else|elif|endif)[^#]*)*))?(#endif)/gm,
  (_, start: string, not: string, first: string, between = '', second = '', end: string) => {
    const blank = (part: string) => part.replace(/[^\n]/g, ' ')
    return blank(start) + (not ? first : blank(first)) + blank(between) + (not ? blank(second) : second) + blank(end)
  })

/** Behind a text that starts at `at`. */
function pastText(text: string, at: number): number {
  while (++at < text.length && text[at] !== '"') if (text[at] === '\\') at++
  return at + 1
}

/** Where a bracket that is opened at `at` is closed again. Brackets in texts don't count. */
export function closing(text: string, at: number): number {
  let depth = 0
  for (let index = at; index < text.length; index++) {
    const char = text[index]!
    if (char === '"') index = pastText(text, index) - 1
    else if ('([{'.includes(char)) depth++
    else if (')]}'.includes(char) && --depth === 0) return index
  }
  return text.length
}

/**
 * A value that is written out in Objective-C or Swift: a text, a number, yes or no, or a list or table of those. Of what the app
 * only works out while it runs there is nothing, except what it takes from its Info.plist.
 */
export function literalAt(text: string, from: number, info: Record<string, Json> = {}): Json | undefined {
  let at = from
  const space = () => { while (/\s/.test(text[at] ?? '')) at++ }
  // To the end of something that isn't written out.
  const skip = (): Json | undefined => {
    const start = at
    while (at < text.length && !',;)]}'.includes(text[at]!)) at = '([{'.includes(text[at]!) ? closing(text, at) + 1 : text[at] === '"' ? pastText(text, at) : at + 1
    const key = /(?:objectForInfoDictionaryKey:\s*@|forInfoDictionaryKey:\s*|[iI]nfoDictionary\??!?\]?\s*(?:objectForKey:\s*@|\[\s*@?))"([^"]+)"/.exec(text.slice(start, at))?.[1]
    return key === undefined ? undefined : info[key]
  }
  const value = (isInside: boolean): Json | undefined => {
    space()
    const start = at, found = plain()
    if (found === undefined) { at = start; return skip() }
    space()
    // More behind it makes it something else, but for a type in Swift.
    if (isInside) { if (!',:)]}'.includes(text[at] ?? ',') && !/^as[?!]?\s/.test(text.slice(at, at + 4))) { at = start; return skip() } if (text[at] === 'a') skip() }
    return found
  }
  const plain = (): Json | undefined => {
    const number = /(-?(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][-+]?\d+)?))[fFuUlL]*(?![\w.])/y, word = /(?:YES|NO|true|false|TRUE|FALSE)\b/y
    // A bracket with something and then a word in it isn't a list, but asks for something in Objective-C.
    if (text[at] === '[' && /^\s+\w+\s*[\]:]/.test(text.slice(text[at + 1] === '[' ? closing(text, at + 1) + 1 : at + 1 + /^[\w.]*/.exec(text.slice(at + 1))![0].length))) return undefined
    if (text[at] === '@') at++
    if (text[at] === '(') {
      at++
      const inside = value(true)
      space()
      if (text[at] !== ')') return undefined
      at++
      return inside
    }
    if (text[at] === '"') {
      let all = ''
      // In Objective-C texts next to each other are one.
      for (let isMore = true; isMore;) {
        const [whole, inside] = /^"((?:[^"\\]|\\[^])*)"/.exec(text.slice(at)) ?? []
        if (inside === undefined || /\\\(/.test(inside)) return undefined
        all += inside.replace(/\\(?:u\{?([\da-fA-F]{4,6})\}?|([^]))/g, (_, code: string, one: string) => (code ? String.fromCodePoint(Number.parseInt(code, 16)) : ({ n: '\n', t: '\t', r: '\r', 0: '\0' } as Record<string, string>)[one] ?? one))
        at += whole!.length
        const next = /^\s*@?(?=")/.exec(text.slice(at))
        isMore = !!next
        if (next) at += next[0].length
      }
      return all
    }
    number.lastIndex = word.lastIndex = at
    const digits = number.exec(text), said = word.exec(text)?.[0]
    if (digits) { at += digits[0].length; return Number(digits[1]!.replaceAll('_', '')) }
    if (said) { at += said.length; return /^(?:YES|true)$/i.test(said) }
    if (text[at] !== '[' && text[at] !== '{') return undefined
    const end = text[at] === '[' ? ']' : '}', list: Json[] = [], table: Record<string, Json> = {}
    let isTable = end === '}'
    at++
    for (space(); at < text.length && text[at] !== end; space()) {
      if (text[at] === ',') { at++; continue }
      if (text[at] === ':') { isTable = true; at++; continue }
      const before = at, first = value(true)
      space()
      if (text[at] === ':') {
        isTable = true
        at++
        const second = value(true)
        if (typeof first === 'string' && second !== undefined) table[first] = second
      } else if (isTable || at === before) return undefined
      else if (first !== undefined) list.push(first)
      else return undefined
    }
    at++
    return isTable ? table : list
  }
  return value(false)
}

/** What a type in the description of a native module gets from one that isn't there: nothing, but of the right kind. */
function emptyOf(type: string): Json | undefined {
  const plain = type.trim()
  if (/^(?:string|UnsafeMixed)$/.test(plain)) return ''
  if (/^(?:number|Double|Int32|Float|CodegenTypes\.\w+)$/.test(plain)) return 0
  if (plain === 'boolean') return false
  if (/\[\]$|^(?:\$?Read[oO]nly)?Array</.test(plain)) return []
  return /^(?:\{|Object\b|object\b|UnsafeObject\b|Record<)/.test(plain) ? {} : undefined
}

/** The functions in the TypeScript or Flow interface of a native module, as `Spec` has them. */
export function answersIn(text: string): Record<string, Answer> {
  const start = /\binterface\s+\w+\s+extends\s+(?:\w+\.)?TurboModule\s*\{/.exec(text), found: Record<string, Answer> = {}
  if (!start) return found
  const from = start.index + start[0].length, body = text.slice(from, closing(text, from - 1))
  const method = /(?:^|[;,{}\n])\s*(?:readonly\s+|\+)?(\w+)\??\s*:?\s*(?=\()/g
  for (let match = method.exec(body); match; match = method.exec(body)) {
    const open = match.index + match[0].length, rest = body.slice(method.lastIndex = closing(body, open) + 1)
    // To the end of the line, or of what it opens there.
    const [, type = ''] = /^\s*(?::|=>)\s*((?:\{(?:[^{}]|\{[^{}]*\})*\}|<(?:[^<>]|<[^<>]*>)*>|[^;,\n{<])*)/.exec(rest) ?? []
    const later = /^Promise\s*<([^]*)>$/.exec(type.trim())?.[1], value = emptyOf(later ?? type)
    if (match[1] !== 'getConstants') found[match[1]!] = { how: later === undefined ? 'now' : 'later', ...value === undefined ? {} : { value } }
  }
  for (const [, name] of body.matchAll(/(?:readonly\s+|\+)?(\w+)\s*:\s*(?:\w+\.)?EventEmitter\s*</g)) found[name!] = { how: 'listen' }
  return found
}

/** The functions that native code gives to JavaScript with React Native's macros. */
function exported(text: string): Record<string, Answer> {
  const found: Record<string, Answer> = {}
  for (const match of text.matchAll(/\b_?RCT_(?:EXPORT|EXTERN|REMAP|EXTERN_REMAP)_(?:_?BLOCKING_SYNCHRONOUS_)?METHOD\s*(?=\()/g)) {
    const open = match.index + match[0].length, inside = text.slice(open + 1, closing(text, open)), name = /^\s*(\w+)/.exec(inside)?.[1]
    if (name) found[name] = { how: inside.includes('RCTPromiseResolveBlock') ? 'later' : 'now' }
  }
  return found
}

/** The constants that a class has for JavaScript, as far as they are written out. */
function constantsIn(text: string, info: Record<string, Json>): Record<string, Json> {
  const start = /\b(?:constantsToExport|getConstants)\b[^{;]*\{/.exec(text)
  if (!start) return {}
  const from = start.index + start[0].length, body = text.slice(from, closing(text, from - 1))
  const at = /\breturn\s+/.exec(body), found = literalAt(body, at ? at.index + at[0].length : 0, info)
  return typeof found === 'object' && !Array.isArray(found) ? found : {}
}

/** How React Native knows a view: without what the names of its class can have around that. */
const viewName = (name: string) => name.replace(/^RCT(?=[A-Z])|Manager$/g, '')
const plainName = (name: string | undefined) => name?.replace(/^RCT(?=[A-Z])/, '')
const lineOf = (text: string, at: number) => text.slice(0, at).split('\n').length

/** The native modules and views in the app itself, by the names its JavaScript knows. `info` is its Info.plist. */
export function ownModules(project: ExpoProject, ios = join(project.root, 'ios'), info: Record<string, Json> = {}): NativeModule[] {
  const { root } = project, found = new Map<string, NativeModule>()
  const add = (name: string, file: string, line: number, more: Partial<NativeModule> = {}) => {
    const { constants = {}, answers = {}, isView } = more, before = found.get(name)
    if (before) { Object.assign(before.constants, constants); Object.assign(before.answers, answers) } else found.set(name, { name, ...isView ? { isView } : {}, file, line, constants: { ...constants }, answers: { ...answers } })
  }
  const files = nativeCode(ios).map(path => ({ file: relative(root, path), text: released(withoutComments(readFileSync(path, 'utf8'))) }))
  const swift = files.filter(({ file }) => file.endsWith('.swift'))
  for (const { file, text } of files) {
    if (file.endsWith('.swift')) continue
    // One file can have several, each from its @implementation or @interface to the end of that.
    for (const { 0: whole, 1: kind, 2: own, index: at } of text.matchAll(/@(implementation|interface)\b\s*(\w*)[^]*?@end/g)) {
      // Without a name it has that of its class, and React Native takes `RCT` off.
      const match = /\bRCT_(?:EXPORT_MODULE(?:_NO_LOAD)?|EXTERN_MODULE|EXTERN_REMAP_MODULE)\s*\(\s*(\w*)(?:\s*,\s*(\w+))?/.exec(whole), name = plainName(match?.[1] || own)
      if (!match || !name) continue
      const isView = (/\bRCT_(?:EXPORT|CUSTOM|REMAP)_(?:SHADOW_|VIEW_)+PROPERTY\b|\bRCTViewManager\b|-\s*\(\s*UIView\s*\*\s*\)\s*view\b/.test(whole) || new RegExp(`\\b${own || name}\\s*:\\s*RCTViewManager\\b`).test(text))
      const ownClass = kind === 'interface' ? swift.find(one => new RegExp(`\\bclass\\s+(?:${match[1]}|${match[2]})\\b|@objc\\(\\s*${match[1]}\\s*\\)`).test(one.text)) : undefined
      add(isView ? viewName(name) : name, file, lineOf(text, at + match.index), { constants: constantsIn(ownClass?.text ?? whole, info), answers: exported(whole), ...isView ? { isView: true as const } : {} })
    }
    // A macro that stands outside of both: RCT_EXTERN_MODULE opens the interface itself.
    for (const match of text.matchAll(/\bRCT_EXTERN_(?:REMAP_)?MODULE\s*\(\s*(\w+)/g)) {
      const name = plainName(match[1])!
      // One in an interface is there already, a view without the end of its name.
      if (!found.has(name) && !found.get(viewName(name))?.isView) add(name, file, lineOf(text, match.index))
    }
  }
  for (const file of codeIn(project)) {
    const raw = readFileSync(join(root, file), 'utf8')
    if (!/TurboModuleRegistry|NativeComponent/.test(raw)) continue
    const text = withoutComments(raw)
    for (const match of text.matchAll(/\bTurboModuleRegistry\s*\.\s*get(Enforcing)?\s*(?:<[^()]*>)?\s*\(\s*(["'`])(\w+)\2/g)) {
      // Code that goes on without one is told that there is none, unless the native half has the name.
      if (match[1] || found.has(match[3]!) || !files.length || files.some(one => one.text.includes(`"${match[3]}"`))) add(match[3]!, file, lineOf(text, match.index), { answers: answersIn(text) })
    }
    for (const match of text.matchAll(/\b(?:requireNativeComponent|codegenNativeComponent)\s*(?:<(?:[^<>()]|<[^<>]*>)*>)?\s*\(\s*(["'`])(\w+)\1/g)) {
      const name = match[2]!, manager = found.get(viewName(name))
      if (manager?.isView && manager.name !== name) { found.delete(manager.name); found.set(name, { ...manager, name }) }
      if (!found.has(name)) add(name, file, lineOf(text, match.index), { isView: true })
    }
  }
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1))
}

/** How the app's native code starts React Native: with which file, by which name, and with which properties. */
export interface Start { root?: string, module?: string, props?: Record<string, Json>, /** Whether there are some that it only works out while it runs. */ isPartly?: true }

export function startIn(files: string[], info: Record<string, Json> = {}): Start {
  // What starts an app is in a delegate, nearly always.
  const ordered = files.toSorted((a, b) => Number(/Delegate/.test(b)) - Number(/Delegate/.test(a))).map(file => withoutComments(readFileSync(file, 'utf8')))
  const first = (pattern: RegExp) => { for (const text of ordered) { const found = pattern.exec(text); if (found) return found[1] } return undefined }
  const start: Start = { root: first(/BundleRoot\s*:\s*@?"([^"]+)"/), module: first(/(?:\bwithModuleName\s*:|\bmoduleName\s*[:=]|\bstartReactNativeWithModuleName\s*:|\bReactNativeView\s*\(\s*moduleName\s*:)\s*@?"([^"]+)"/) }
  for (const text of ordered.map(released)) {
    const match = /\b(?:initialProps|initialProperties)\s*(?::\s*\[[^\]=]*\]\??\s*)?[:=]\s*/.exec(text)
    if (!match) continue
    let from = match.index + match[0].length
    const name = /^(?:self\.)?([a-zA-Z_]\w*)\s*[,);\n]/.exec(text.slice(from))?.[1]
    // It can have a name of its own, which it got before.
    if (name) from = ((found): number => (found ? found.index + found[0].length : -1))(new RegExp(`\\b${name}\\s*(?::\\s*\\[[^\\]=]*\\]\\??\\s*)?=\\s*`).exec(text))
    if (from < 0 || name === 'nil') continue
    const props = literalAt(text, from, info)
    if (typeof props === 'object' && !Array.isArray(props) && Object.keys(props).length) start.props = props
    const written = text.slice(from, '[{'.includes(text[from + Number(text[from] === '@')] ?? ' ') ? closing(text, from + Number(text[from] === '@')) + 1 : from)
    if ([...written.matchAll(/"[^"]*"\s*:/g)].length > countOf(props)) start.isPartly = true
    break
  }
  return start
}
const countOf = (value: Json | undefined): number => (typeof value !== 'object' ? 0 : Array.isArray(value) ? value.reduce<number>((sum, one) => sum + countOf(one), 0) : Object.values(value).reduce<number>((sum, one) => sum + 1 + countOf(one), 0))
