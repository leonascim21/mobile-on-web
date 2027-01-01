import { blank } from '../swift.ts'
import { endOf, partsAt } from './edits.ts'
import { withErrors } from './errors.ts'
import { classBound } from './optional.ts'

/**
 * An app's Swift file as an iPhone would compile it. The web SDK says no to every `os(...)`, so
 * without this an app would build its Mac or fallback code. Lines and columns stay where they are
 * for the compiler's messages, apart from what follows a change on the same line.
 *
 * The rules are those of swiftui-web's scripts/ios-conditions.py, plus the simulator: code an app
 * keeps for the simulator is there because the hardware is missing, which is true here as well.
 */
export const asOnPhone = (original: string): string => answered(original, true)
/** The same for code that asks what system it is on because of the C library it uses: that is the web's. */
export const asOnWeb = (original: string): string => answered(original, false)

/** A Package.swift as a Mac reads it, wherever this runs. */
export function asOnMac(original: string): string {
  const masked = blank(original).split('\n')
  return original.split('\n').map((line, index) => /^\s*#\s*(?:if|elseif)\b/.test(masked[index]!)
    ? replaceCode(line, masked[index]!, [[/\bos\(\s*macOS\s*\)/g, 'true'], [/\bos\(\s*(?!macOS\b)\w+\s*\)/g, 'false'],
      [/\bcanImport\(\s*(?:Darwin|ObjectiveC|AppKit)\s*\)/g, 'true'], [/\bcanImport\(\s*(?:Glibc|Musl|Android|FoundationNetworking)\s*\)/g, 'false']]) : line).join('\n')
}

function answered(original: string, onPhone: boolean): string {
  const source = withErrors(withoutObjectiveC(withoutOtherPlaces(original)))
  const masked = blank(source).split('\n'), hasDarwin = masked.some(line => /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s+(?:\w+\s+)?Darwin\b/.test(line))
  const result = source.split('\n').map((line, index) => {
    const code = masked[index]!
    if (/^\s*#\s*(?:if|elseif)\b/.test(code)) {
      const rules: [RegExp, string][] = onPhone ? [[/\bos\(\s*iOS\s*\)|\btargetEnvironment\(\s*simulator\s*\)|\bcanImport\(\s*Darwin\s*\)/g, 'true'],
        // The C libraries of other systems, which the web SDK has parts of.
        [/\bcanImport\(\s*(?:Glibc|Musl|Bionic|Android|WinSDK|CRT|wasi_pthread|WASILibc)\s*\)/g, 'false']]
        // There is a module of that name, so that a C function an iPhone has can be found.
        : [[/\bcanImport\(\s*Darwin\s*\)/g, 'false']]
      // Asked for what came with Xcode 27: the browser's frameworks are those of iOS 26.
      if (onPhone) rules.push([/\bcompiler\(\s*>=\s*6\.(?:[4-9]|\d\d)[\d.]*\s*\)/g, 'false'], [/\bcompiler\(\s*<\s*6\.(?:[4-9]|\d\d)[\d.]*\s*\)/g, 'true'])
      // This guard is about another Foundation than the one here, which has what it hides.
      if (/\bcanImport\(\s*Foundation\s*\)|\bFoundationNetworking\b/.test(code)) rules.push([/\bos\(\s*WASI\s*\)/g, 'false'])
      return replaceCode(line, code, rules)
    }
    // An iPhone has Foundation whole.
    return replaceCode(line, code, /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s/.test(code)
      // The browser's modules have no modules inside them: what is in Apple's is in the whole.
      ? [[/\bFoundation(?:Essentials|Internationalization)\b|\bObjectiveC\b/g, 'Foundation'], [/(?<=\bimport\s+\w+)\.[\w.]+/g, '']]
      : [[/\bFoundation(?:Essentials|Internationalization)\.(?=[A-Za-z_])/g, 'Foundation.'],
        // A price from the App Store is an `NSDecimalNumber`, which only Objective-C turns into a `Decimal`.
        [/(?<![\w.?!)\]])(?=[^\W\d])(?<!\b(?:let|var|is)\s+)(?:\w+(?:\([^()]*\))?[?!]?\.)*\w+(?:\([^()]*\))?\s+as\s+Decimal\b\??(?![\w.])|(?<=\))\s+as\s+Decimal\b(?![\w.?])/g, (text: string) => `${text.replace(/\s+as\s+Decimal\??$/, '')}._decimal`],
        // A request for one class of objects is another type than one for any, and only Objective-C lets one stand for the other.
        [/(?<=[\w)\]])\s+as([!?])\s+NSFetchRequest<\s*[\w.]+\s*>/g, (text: string) => {
          const [, sign, type] = /as([!?])\s+NSFetchRequest<\s*([\w.]+)/.exec(text)!
          return `._as(${type}.self)${sign === '?' ? ` as NSFetchRequest<${type}>?` : ''}`
        }],
        // What a class is called, which any NSObject says of itself.
        [/\btype\(of:\s*\w+\s*\)\.description\(\)/g, (text: string) => `String(reflecting: ${text.replace(/\.description\(\)$/, '')})`],
        // A text or a number is no object here, as in the defaults of Firebase's remote config: ["greeting": "Hello" as NSObject].
        [/\bNSObject\b(?:(?!\s*:)(?<=(?:"|(?<!\w)\d[\d._]*|\b(?:true|false))\s+as\s+NSObject)|(?=\s*\])(?<=\[\s*String\s*:\s*NSObject))/g, 'Any'],
        // In a browser every version is new enough, but the frameworks there are those of iOS 26, and so is the version they give.
        [/#available\([^()]*\biOS\s+(?:2[7-9]|[3-9]\d|\d{3,})\b[^()]*\)/g, 'false'], [/#unavailable\([^()]*\biOS\s+(?:2[7-9]|[3-9]\d|\d{3,})\b[^()]*\)/g, 'true'],
        // There is one process to know about, and only Foundation itself makes what knows about it here.
        [/\bProcessInfo\(\)/g, 'ProcessInfo.processInfo'],
        // A place in a file is a number on an iPhone, and a structure in the web's C library.
        [/\bfpos_t\b/g, 'Int64'],
        // The C library's name, as in `Darwin.open(…)`: Foundation brings it, so a file may not import it by name.
        ...(hasDarwin ? [] : [[/(?<![.\w])Darwin\.(?=[a-z_])/g, 'Foundation.'] as [RegExp, string]]),
        // Types the browser's C library and Foundation have in another form.
        [/\bUnsafeMutablePointer<\s*FILE\s*>/g, 'OpaquePointer'], [/\bUnmanaged<\s*CFString\s*>/g, 'Unmanaged<AnyObject>'],
        // `Double(1 << 53)` counts in `Int`, which has 32 bits in a browser: it would quietly be zero.
        [/\b\d+(?=\s*<<\s*(?:3[1-9]|[45]\d|6[0-3])\s*(?:\)\s*)?(?:[-+]\s*\d+\s*)?\))(?<=\b(?:Double|Float|CGFloat|TimeInterval|U?Int64)\(\s*(?:\(\s*)?\d+)/g, 'Int64($&)']])
  }).join('\n')
  // SwiftUI and UIKit bring Foundation on an iPhone, and here UIKit only brings a part of it. Swift turns an error into an
  // `NSError` only when it is imported by name, and the C library is found through that name as well. An import may stand
  // last, where no line moves.
  const needsFoundation = masked.some(line => /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s+UIKit\b|\bas[?!]?\s+NSError\b|(?<![.\w])Foundation\./.test(line) || !hasDarwin && /(?<![.\w])Darwin\.(?=[a-z_])/.test(line))
  return needsFoundation && !masked.some(line => /^\s*(?:@\w+\s+)*(?:\w+\s+)?import\s+Foundation\b/.test(line)) ? `${result}\nimport Foundation\n` : result
}

/**
 * Takes out what gives code the place of another file. The compiler's messages are then about the files that are there, which
 * a build looks at to repair a calculation, and never about one that somebody else's code names.
 */
const withoutOtherPlaces = (source: string): string => {
  if (!source.includes('#sourceLocation')) return source
  const code = blank(source)
  return [...code.matchAll(/#sourceLocation\b\s*(?:\([^()]*\))?/g)].reduce((text, { index, 0: { length } }) => text.slice(0, index) + text.slice(index, index + length).replace(/[^\n]/g, ' ') + text.slice(index + length), source)
}

/**
 * The web SDK has no Objective-C runtime. An app mostly needs it to hand UIKit a method, and Swift
 * can do that itself: `#selector(tapped(_:))` becomes `Selector("tapped:", Pad.tapped(_:))`, which
 * the browser's UIKit calls. Anything else that needs the runtime stays, for the compiler to refuse.
 */
export function withoutObjectiveC(source: string): string {
  if (!/@objc|#selector|@IB|#keyPath|@NSManaged/.test(source)) return source
  const code = blank(source)
  const changes: { at: number, length: number, text: string }[] = []
  for (const match of code.matchAll(/@objc(?:Members)?\b(?:[ \t]*\([\w:]*\))?|@IB(?:Action|Inspectable|Designable)\b/g)) {
    // An optional requirement only exists in Objective-C.
    const next = /^\s*(?:@\w+\s+)*(?:\w+\s+)*(protocol|optional)\b/.exec(code.slice(match.index + match[0].length)), open = code.indexOf('{', match.index)
    if (next && (next[1] === 'optional' || open < 0 || /\boptional\b/.test(code.slice(open, endOf(code, open))))) continue
    changes.push({ at: match.index, length: match[0].length, text: ' '.repeat(match[0].length) })
    // Only classes have an Objective-C protocol, so one can be held weakly.
    const bound = next && classBound(code.slice(match.index, open))
    if (bound) changes.push({ at: match.index + bound.at, length: 0, text: bound.text })
  }
  for (const match of code.matchAll(/#selector\(\s*(?:self\.)?((?:\w+\.)*)(\w+)(\([\w:]*\))?\s*\)/g)) {
    const [all, path, name, labels = ''] = match as unknown as [string, string, string, string | undefined]
    const owner = path || `${typeAround(code, match.index)}.`
    if (owner === '.') continue
    changes.push({ at: match.index, length: all.length, text: `Selector("${selectorName(name, labels)}", ${owner}${name}${labels})` })
  }
  // `#keyPath(CALayer.isHidden)` is only a text: the names after the type.
  for (const match of code.matchAll(/#keyPath\(\s*([\w.\s]+?)\s*\)/g)) {
    const names = match[1]!.split('.').map(name => name.trim()), first = names.findIndex(name => !/^(?:[A-Z]|self$)/.test(name))
    if (first < 0) continue
    // Apple's own classes have `isHidden` as `hidden` in Objective-C.
    const path = names.slice(first).map(name => (/^(?:CA|UI)[A-Z]/.test(names[0]!) ? name.replace(/^is([A-Z])/, (_, letter: string) => letter.toLowerCase()) : name)).join('.')
    changes.push({ at: match.index, length: match[0].length, text: JSON.stringify(path) })
  }
  // A layer's own property, whose value Core Animation keeps so that it can animate it.
  for (const match of code.matchAll(/@NSManaged\s+((?:(?:public|open|internal|private|fileprivate)\s+)?)var\s+(\w+)\s*:\s*([\w.<>[\] ]+[?!]?)/g)) {
    if (!isInLayer(code, match.index)) continue
    const [all, access, name, type] = match as unknown as [string, string, string, string]
    changes.push({ at: match.index, length: all.length, text: `${access}var ${name}: ${type.trim()} { get { _ownValue("${name}") } set { _setOwnValue(newValue, "${name}") } }` })
  }
  changes.push(...managedIn(code))
  for (const { at, length, text } of changes.sort((a, b) => b.at - a.at)) source = source.slice(0, at) + text + source.slice(at + length)
  return source
}

/** Where a type ends in blanked code: at the end of its line, unless a bracket is still open there. */
function endOfType(code: string, at: number): number {
  let depth = 0
  for (; at < code.length; at++) {
    if ('([<'.includes(code[at]!)) depth++
    else if (')]'.includes(code[at]!) || code[at] === '>' && code[at - 1] !== '-') { if (depth-- === 0) break }
    else if (depth === 0 && /[\n;{}=,]|@/.test(code[at]!)) break
  }
  return at - /\s*$/.exec(code.slice(0, at))![0].length
}

interface Managed { at: number, /** What stands before it. */ before: string, /** The words between `@NSManaged` and `var` or `func`. */ between: string, kind: string, name: string, /** What Core Data calls it. */ named?: string, after: number, isPrivate: boolean }

const attributes = String.raw`@\w+(?:\([^()]*\))?`, access = 'public|open|internal|private|fileprivate|package|override|dynamic|final|weak|unowned|nonisolated'
const managedWord = new RegExp(String.raw`@NSManaged\b((?:\s+(?:${attributes}|(?:${access})(?:\((?:set|unsafe)\))?))*)\s+(var|func)\s+(`+'`?\\w+`?'+String.raw`)\s*`, 'g')
const wordsBefore = new RegExp(String.raw`(?:${attributes}\s+|\b(?:${access})(?:\((?:set|unsafe)\))?\s+)*$`)

/** Everything in blanked code that says `@NSManaged`. `@objc(name)` can give a property another name for Core Data. */
export const managedMembers = (code: string): Managed[] => [...code.matchAll(managedWord)].map(match => {
  const [all, between, kind, written] = match as unknown as [string, string, string, string]
  const before = wordsBefore.exec(code.slice(Math.max(0, match.index - 400), match.index))![0], words = before + between
  return {
    at: match.index, before, between, kind, name: written.replaceAll('`', ''), named: /@objc\s*\(\s*([\w:]+)\s*\)/.exec(words)?.[1], after: match.index + all.length,
    isPrivate: /\b(?:file)?private\b(?!\s*\()/.test(words),
  }
})

/**
 * Core Data's own properties and methods, which Objective-C fills in when they are first used. A property reads and
 * writes the value of its name. A method adds to a relationship or changes it.
 */
function managedIn(code: string): { at: number, length: number, text: string }[] {
  const changes: { at: number, length: number, text: string }[] = []
  for (const { at, before, between, kind, name, named, after } of managedMembers(code)) {
    if (isInLayer(code, at)) continue
    let end: number, body: string | undefined
    if (kind === 'var') {
      if (code[after] !== ':') continue
      end = endOfType(code, after + 1)
      const key = JSON.stringify(named ?? name)
      body = `{ get { _managed(${key}) } set { _setManaged(newValue, ${key}) } }`
    } else {
      if (code[after] !== '(') continue
      const { parts, end: close } = partsAt(code, after), result = /^\s*->\s*/.exec(code.slice(close))
      end = result ? endOfType(code, close + result[0].length) : close
      body = bodyOf(name, named, parts.map(part => part.text))
    }
    // One that has a body already needs none.
    if (!body || /^\s*\{/.test(code.slice(end))) continue
    // Core Data's own are for every thread, also in a class that is on the main one.
    const word = '@NSManaged'.length
    changes.push({ at, length: word, text: /\bnonisolated\b|@MainActor\b/.test(before + between) ? ' '.repeat(word) : 'nonisolated' }, { at: end, length: 0, text: ` ${body}` })
    // Only what is stored can be held weakly.
    for (const one of between.matchAll(/\b(?:weak|unowned)\b/g)) changes.push({ at: at + word + one.index, length: one[0].length, text: ' '.repeat(one[0].length) })
  }
  return changes
}

const isInLayer = (code: string, at: number) => /\bclass\s+\w+\s*:[^{]*\bCA\w*Layer\b[^{]*$/.test(headAround(code, at))

/** What a method of Core Data's does, from its Objective-C name or else from how Swift calls it. */
function bodyOf(name: string, selector: string | undefined, parts: string[]): string | undefined {
  const values = parts.filter(part => part.trim()).map(part => {
    const [, label, own] = /^\s*(`?\w+`?)(?:\s+(`?\w+`?))?\s*:/.exec(part) ?? []
    return { label: label ?? '', value: `${own ?? label ?? ''}${/:\s*NSIndexSet\b/.test(part) ? ' as IndexSet' : ''}` }
  })
  const [first, second] = values.map(one => one.value), types = parts.map(part => part.slice(part.indexOf(':') + 1).trim())
  const key = (text: string) => JSON.stringify(text[0]!.toLowerCase() + text.slice(1))
  const primitive = /^(?:set)?[pP]rimitive[A-Z]/.test(name)
  if (primitive && !first) return `{ _managed("${name}") }`
  if (primitive && first) return `{ _setManaged(${first}, "primitive${name.slice('setPrimitive'.length)}") }`
  if (!first) return undefined
  const says = (pattern: RegExp) => pattern.exec(selector ?? '')?.slice(1).find(Boolean)
  const spelled = says(/^(?:insertObject:in(\w+)AtIndex:|insert(\w+):atIndexes:|removeObjectFrom(\w+)AtIndex:|remove(\w+)AtIndexes:|replaceObjectIn(\w+)AtIndex:\w+:|replace(\w+)AtIndexes:\w+:|(?:add|remove)(\w+)Object:|(?:add|remove)(\w+):)$/)
  const to = spelled ?? /^(?:add|remove|replace|insert)(?:To|From|Into)?([A-Z]\w*?)(?:Object)?$/.exec(name)?.[1]
  if (!to) return undefined
  const kind = /^(add|insert|remove|replace)/.exec(selector ?? name)?.[1]
  const isAt = values.at(-1)!.label === 'at' || /AtIndex(?:es)?:/i.test(selector ?? '') || /^(?:Int|IndexSet|NSIndexSet)$/.test(types.at(-1)!)
  switch (kind) {
    case 'add': return `{ _genAdd(${first}, ${key(to)}) }`
    case 'insert': return second && `{ _genInsert(${first}, at: ${second}, ${key(to)}) }`
    case 'remove': return `{ _genRemove(${isAt ? 'at: ' : ''}${first}, ${key(to)}) }`
    case 'replace': return second && `{ _genReplace(at: ${first}, with: ${second}, ${key(to)}) }`
  }
}

/** What stands before the brace a place in blanked code is inside of. */
function headAround(code: string, at: number): string {
  let depth = 0
  for (let i = at - 1; i >= 0; i--) {
    if (code[i] === '}') depth++
    else if (code[i] === '{' && depth-- === 0) return code.slice(Math.max(code.lastIndexOf('{', i - 1), code.lastIndexOf('}', i - 1)) + 1, i)
  }
  return ''
}

/** Takes away the word that has Interface Builder fill a property. */
export const withoutOutlets = (source: string): string => {
  const code = blank(source)
  return source.replace(/@IB(?:Outlet|SegueAction)\b/g, (word, at: number) => code.startsWith(word, at) ? ' '.repeat(word.length) : word)
}

/** The words Swift doesn't put a `With` in front of or behind. */
const prepositions = new Set('above after along alongside as at before below by following for from given in including inside into matching of on passing preceding since to until using via when with within'.split(' '))

/** `move(_:with:)` as Objective-C writes it: `move:with:`. */
export function selectorName(name: string, labels: string): string {
  const [first, ...rest] = labels.slice(1, -1).split(':').slice(0, -1)
  if (first === undefined) return name
  const isJoined = [/^[A-Z]*[a-z]*/.exec(first)![0], /[A-Z]?[a-z]*$/.exec(name)![0]].some(word => prepositions.has(word.toLowerCase()))
  const start = first === '_' ? '' : `${isJoined ? '' : 'With'}${first[0]!.toUpperCase()}${first.slice(1)}`
  return `${name}${start}:${rest.map(label => `${label === '_' ? '' : label}:`).join('')}`
}

/** The type a place in blanked code belongs to. */
function typeAround(code: string, at: number): string | undefined {
  const open: (string | undefined)[] = []
  let from = 0
  for (const match of code.slice(0, at).matchAll(/[{}]/g)) {
    if (match[0] === '}') open.pop()
    else open.push(/\b(?:class|struct|enum|actor|extension)\s+(?!func\b|var\b|let\b)([\w.]+)[^;{}]*$/.exec(code.slice(from, match.index))?.[1])
    from = match.index + 1
  }
  return open.findLast(name => name)
}

/** Replaces in a line only what is code. */
function replaceCode(line: string, code: string, rules: [RegExp, string | ((text: string) => string)][]): string {
  const changes = rules.flatMap(([pattern, text]) => [...code.matchAll(pattern)].map(match => ({ at: match.index, length: match[0].length, text })))
  for (const { at, length, text } of changes.sort((a, b) => b.at - a.at)) {
    const was = line.slice(at, at + length)
    line = line.slice(0, at) + (typeof text === 'string' ? text.replace('$&', was) : text(was)) + line.slice(at + length)
  }
  return line
}
