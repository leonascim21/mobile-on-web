import { blank } from '../swift.ts'
import { compiledLines } from './conditions.ts'
import { endOf, ownMembers, partsAt } from './edits.ts'
import { asOnPhone } from './source.ts'

interface Class { file: string, name: string, parent: string, /** The place of the brace that closes it. */ end: number }
interface Member { file: string, owner: string, name: string, kind: string, labels: string, isOverride: boolean, from: number, nameAt: number, open: number, close: number, before: string, /** What a member is without saying so: `public` in a `public extension`. */ inherits: string, code: string }

/** Says of each place in a file whether it is compiled: yes, no, or undefined where only the compiler can say. */
export function whereCompiled(code: string, rules: (text: string) => string): (at: number) => boolean | undefined {
  if (!/^[ \t]*#if\b/m.test(code)) return () => true
  const lines = code.split('\n')
  // The rules answer what only an iPhone or a page can, and move no line. All that counts here are the conditions.
  const conditions = lines.map(line => /^\s*(?:#|&&|\|\|)/.test(line) ? line : '').join('\n')
  // An older compiler or an older Swift than these isn't here. Where a module is in Swift 4 after all, the compiler says so.
  const isNew = (text: string) => text.replace(/\b(?:swift\s*\(\s*>=\s*[1-5]|compiler\s*\(\s*>=\s*(?:[1-5]|6\.[0-3]|6(?!\.)))(?!\d)[\d.]*\s*\)/g, 'true')
  const answers = compiledLines(isNew(blank(rules(conditions))).split('\n'), new Set(), () => true), starts: number[] = []
  for (let i = 0, at = 0; i < lines.length; at += lines[i++]!.length + 1) starts.push(at)
  return at => answers[starts.findLastIndex(start => start <= at)]
}

/** Words that can be a parameter's name in a declaration, but not a value in a call. */
const reserved = /^(?:_|Any|Self|as|associatedtype|await|break|case|catch|class|continue|default|defer|deinit|do|else|enum|extension|fallthrough|false|fileprivate|for|func|guard|if|import|in|init|internal|is|nil|operator|precedencegroup|private|protocol|public|repeat|rethrows|return|self|static|struct|subscript|super|switch|throw|throws|true|try|typealias|where|while)$/

/**
 * `(for segue: UIStoryboardSegue, sender: Any?)` as its labels, `for:sender:`, and what hands them on, `for: segue, sender: sender`.
 * A parameter the function has no use for, as in `sender _: Any?`, needs a name for that: `names` says which and where.
 */
function parameters(code: string): { labels: string, call: string, names: { at: number, length: number, text: string }[] } | undefined {
  const names: { at: number, length: number, text: string }[] = []
  const found = partsAt(code, 0).parts.map(({ text, at }, index) => {
    const [all, before, label, name, type] = /^(\s*)(`?\w+`?)(?:\s+(`?\w+`?))?\s*:\s*([^]*)$/.exec(text) ?? []
    if (all === undefined || /\.\.\.\s*(?:=|$)|@autoclosure/.test(type!)) return
    let value = name ?? label!
    if (reserved.test(value)) {
      value = `_p${index}`
      const start = at + before!.length + (name === undefined ? label!.length : text.slice(before!.length + label!.length).search(/\S/) + label!.length)
      names.push(name === undefined ? { at: start, length: 0, text: ` ${value}` } : { at: start, length: name.length, text: value })
    }
    return { label: `${label}:`, value: `${label === '_' ? '' : `${label}: `}${/^(?:@\w+\s+)*inout\b/.test(type!) ? '&' : ''}${value}` }
  })
  if (found.some(one => !one)) return
  return { labels: found.map(one => one!.label).join(''), call: found.map(one => one!.value).join(', '), names }
}

/** A declaration on one line and without its comments. Its texts stay as they are. Undefined if it needs its lines, as a text of several does. */
function onOneLine(source: string, code: string): string | undefined {
  const inside: string[] = []
  let line = ''
  for (let i = 0; i < code.length; i++) {
    const letter = code[i]!, isText = inside.at(-1) === '"'
    if (letter === '\n' && /["{]/.test(inside.join(''))) return
    if (letter === '"') isText ? inside.pop() : inside.push(letter)
    // In a text, only what is put into it has brackets.
    else if ('([{'.includes(letter)) inside.push(letter)
    else if (!isText && ')]}'.includes(letter)) inside.pop()
    if (isText || /\S/.test(letter)) line += source[i]
    else if (!/\s$/.test(line)) line += ' '
  }
  return line.trim()
}

/**
 * A class's extension can override what the class inherits, and declare what its subclasses override, only in
 * Objective-C. Here the code stays where it is under a name of its own, and the class says that it has the member and
 * calls it: `extension Screen { override func viewDidLoad() { … } }` becomes
 * `extension Screen { func _Screen_viewDidLoad() { … } }` and `class Screen { override func viewDidLoad() { _Screen_viewDidLoad() } }`.
 * No line moves, so what the compiler says about one is still about the same.
 */
export function withOverridesInClasses(files: Map<string, string | Uint8Array>, rules: (text: string) => string = asOnPhone): void {
  const swift = [...files].filter((entry): entry is [string, string] => entry[0].endsWith('.swift') && typeof entry[1] === 'string')
  if (!swift.some(([, text]) => /\boverride\b/.test(text))) return
  const codes = new Map(swift.map(([file, text]) => [file, blank(text)]))
  const compiled = new Map([...codes].map(([file, code]) => [file, whereCompiled(code, rules)]))
  const classes = new Map<string, Class | undefined>()
  for (const [file, code] of codes) {
    for (const match of code.matchAll(/\bclass\s+(\w+)(?:\s*<[^>{]*>)?\s*(?::\s*([\w.]+)[^{;}]*)?\{/g)) {
      if (compiled.get(file)!(match.index) === false) continue
      const one = { file, name: match[1]!, parent: match[2]?.split('.').at(-1) ?? '', end: endOf(code, match.index + match[0].length - 1) - 1 }
      // Of two classes with one name, either may be meant.
      classes.set(one.name, classes.has(one.name) ? undefined : one)
    }
  }

  const members: Member[] = [], inClass = new Set<string>(), overridden = new Map<string, Set<string>>()
  for (const [file, code] of codes) {
    for (const match of code.matchAll(/\b(extension|class)\s+([\w.]+)(?:\s*<[^>{]*>)?[^{};]*\{/g)) {
      const owner = match[2]!.split('.').at(-1)!, start = match.index + match[0].length
      if (!classes.get(owner) || compiled.get(file)!(match.index) === false) continue
      const inside = ownMembers(code.slice(start, endOf(code, start - 1) - 1))
      for (const one of inside.matchAll(/((?:(?:@\w+(?:\([^()]*\))?|public|open|internal|final|class|static|nonisolated|override|dynamic)[ \t]+)*)(func|var)\s+(\w+)/g)) {
        const nameAt = start + one.index + one[0].length - one[3]!.length, isOverride = /\boverride\b/.test(one[1]!), isCompiled = compiled.get(file)!(nameAt)
        if (isCompiled === false || /\bstatic\b/.test(one[1]!) || /private\s+$/.test(inside.slice(0, one.index)) || (match[1] === 'class' && !isOverride)) continue
        let open = nameAt + one[3]!.length, labels = ''
        if (one[2] === 'func') {
          if (code[open] !== '(') continue
          const close = after(code, open), known = parameters(code.slice(open, close))
          if (!known) continue
          labels = known.labels
          open = close
        }
        const key = `${one[3]}(${labels})`
        if (isOverride) overridden.set(key, (overridden.get(key) ?? new Set()).add(owner))
        if (match[1] === 'class') { inClass.add(`${owner}.${key}`); continue }
        open = code.indexOf('{', open)
        // One without a body (`@NSManaged var name: String`) isn't for here, nor what stands after it.
        if (one[2] === 'var' && /[}@]|\b(?:var|let|func)\b/.test(code.slice(nameAt, open))) continue
        // Where only the compiler knows whether there is one, it stays, for the compiler to refuse.
        if (open < 0 || !isCompiled || /=|\bwillSet\b|\bdidSet\b/.test(code.slice(nameAt, open).replace(/\([^]*\)/, '')) || (one[2] === 'var' && /^\{\s*(?:willSet|didSet|get\s+(?:async|throws))\b/.test(code.slice(open)))) continue
        members.push({ file, owner, name: one[3]!, kind: one[2]!, labels, isOverride, from: start + one.index, nameAt, open, close: endOf(code, open), before: one[1]!, inherits: /\bpublic\s+$/.test(code.slice(0, match.index)) && !/\b(?:public|open|internal|private|fileprivate)\b/.test(one[1]!) ? 'public ' : '', code })
      }
    }
  }

  const isBelow = (name: string, above: string): boolean => {
    for (let one = classes.get(name)?.parent, steps = 0; one && steps < 40; one = classes.get(one)?.parent, steps++) if (one === above) return true
    return false
  }
  /** The first class above one that this module doesn't have. */
  const root = (name: string): string => {
    let one = name
    for (let steps = 0; classes.get(one)?.parent && steps < 40; steps++) one = classes.get(one)!.parent
    return one
  }
  const changes: { file: string, at: number, length: number, text: string, of?: string }[] = [], ends = new Map<string, string[]>()
  for (const one of members) {
    // Two at once are one too many, wherever they are.
    if (inClass.has(`${one.owner}.${one.name}(${one.labels})`)) continue
    // UIKit's classes can't be described in another way here: that one is left out (withoutDescriptions).
    if (/^(?:debugD|d)escription$/.test(one.name) && root(one.owner) !== 'NSObject') continue
    if (!one.isOverride && ![...overridden.get(`${one.name}(${one.labels})`) ?? []].some(name => isBelow(name, one.owner))) continue
    const inner = `_${one.owner}_${one.name}`, said = one.code.slice(one.nameAt + one.name.length, one.open).replace(/\s+/g, ' ').trim()
    const place = /\bclass\b/.test(one.before) ? 'Self.' : ''
    let body: string
    if (one.kind === 'func') {
      const start = one.nameAt + one.name.length, end = after(one.code, start), effects = one.code.slice(end, one.open), { call, names } = parameters(one.code.slice(start, end))!
      const named = (text: string) => names.reduceRight((now, { at, length, text }) => now.slice(0, at) + text + now.slice(at + length), text.slice(start, one.open))
      const head = onOneLine(named(files.get(one.file) as string), named(one.code))
      if (head === undefined) continue
      body = `func ${one.name}${head} { ${/\bre?throws\b|\bthrows\b/.test(effects) ? 'try ' : ''}${/\basync\b/.test(effects) ? 'await ' : ''}${place}${inner}(${call}) }`
    } else {
      const canSet = /(?:^|[\s}])(?:nonmutating\s+)?set\s*(?:\(\w+\)\s*)?\{/.test(ownMembers(one.code.slice(one.open + 1, one.close - 1)))
      body = `var ${one.name}${said} { ${canSet ? `get { ${place}${inner} } set { ${place}${inner} = newValue }` : `${place}${inner}`} }`
    }
    const holder = classes.get(one.owner)!
    // Attributes stand before everything else.
    ends.set(one.owner, [...ends.get(one.owner) ?? [], `${one.before.replace(/\s+/g, ' ').replace(/^(?:@\w+(?:\([^()]*\))? )*/, `$&${one.inherits}`)}${body}`])
    changes.push({ file: one.file, at: one.nameAt, length: one.name.length, text: inner })
    changes.push({ file: one.file, at: one.from, length: one.before.length, text: one.before.replace(/\b(?:override|dynamic)\b\s*/g, '').replace(/\bopen\b/, 'public') })
    if (ends.get(one.owner)!.length === 1) changes.push({ file: holder.file, at: holder.end, length: 0, text: '', of: one.owner })
  }
  for (const change of changes.sort((a, b) => b.at - a.at)) {
    const text = files.get(change.file) as string
    // On the last line of the class, which may have something on it already.
    const added = change.of && `${/[{;\n][ \t]*$/.test(codes.get(change.file)!.slice(0, change.at)) ? '' : '; '}${ends.get(change.of)!.join('; ')} `
    files.set(change.file, text.slice(0, change.at) + (added ?? change.text) + text.slice(change.at + change.length))
  }
}

/** The place after the bracket that closes the one at `at`. */
function after(code: string, at: number): number {
  let depth = 0
  for (let i = at; i < code.length; i++) {
    if ('([{'.includes(code[i]!)) depth++
    else if (')]}'.includes(code[i]!) && --depth === 0) return i + 1
  }
  return code.length
}
