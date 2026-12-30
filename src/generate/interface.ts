import { basename } from 'node:path'
import { type ClassNamed, compileInterface, type InterfaceNames, type Used } from '../interface.ts'
import { blank, importedModule } from '../swift.ts'
import { argumentsAt, endOf, ownMembers, partsAt } from './edits.ts'
import { whereCompiled } from './extensions.ts'
import { asOnPhone, asOnWeb, selectorName, withoutOutlets } from './source.ts'

type Files = Map<string, string | Uint8Array>
interface Module { name: string, files: Files, isApp?: boolean, platform?: 'computer' | 'web', lost?: string[], imports: string[] }
/** A storyboard or xib of a module, with its text. */
export interface InterfaceFile { file: string, module: string, xml: string, /** Its path for the report, if that is another one. */ shown?: string }

interface Type {
  module: string, file: string, code: string, kind: 'class' | 'extension' | 'other'
  /** With the types it is in: `Outer.Inner`. */
  path: string
  /** What Objective-C calls it, where the code says so. */
  other?: string
  parents: string[], words: string
  /** The places behind the brace that opens it and of the one that closes it. */
  from: number, to: number
  /** The type it is in. */
  around?: Type
  isGeneric: boolean, isPrivate: boolean, isCompiled: boolean | undefined
  /** Whether a place in the file is compiled. */
  answers: (at: number) => boolean | undefined
  /** Its own members, with what is inside of them blanked out. */
  members: () => string
}

const nameInSwift = (name: string) => name.replaceAll('-', '_')
const last = (name: string) => name.split('.').at(-1)!

/** The types and extensions of a file, each with where its members are. */
function typesIn(module: Module, file: string, source: string): Type[] {
  const code = blank(source), answers = whereCompiled(code, module.platform === 'web' ? asOnWeb : asOnPhone), found: Type[] = []
  for (const match of code.matchAll(/(?<![.\w])(class|extension|struct|enum|actor|protocol)\s+(?!(?:func|var|let|subscript|override|final|private|public|internal|fileprivate|open)\b)([\w.]+)(\s*<[^{}()]*?>)?\s*(?::([^{}]*?))?(?:\bwhere\b[^{}]*)?\{/g)) {
    const [all, kind, name, generic, list = ''] = match as unknown as [string, string, string, string | undefined, string | undefined]
    const from = match.index + all.length, before = /(?:(?:@\w+(?:\([^()]*\))?|public|open|final|private|fileprivate|internal|package|nonisolated|indirect)\s+)*$/.exec(code.slice(Math.max(0, match.index - 400), match.index))![0]
    const around = found.findLast(one => one.from <= match.index && match.index < one.to)
    const other = /@objc\s*\(\s*(\w+)\s*\)/.exec(before)?.[1]
    const to = endOf(code, from - 1) - 1
    let inside: string | undefined
    found.push({
      module: module.name, file, code, kind: kind === 'class' || kind === 'extension' ? kind : 'other', path: around && kind !== 'extension' ? `${around.path}.${name}` : name, ...(other ? { other } : {}), ...(around ? { around } : {}),
      parents: list.split(/[,&]/).map(one => last(one.replace(/<.*$/s, '').replace(/@\w+/g, '').trim())).filter(Boolean), words: before, from, to, members: () => inside ??= ownMembers(code.slice(from, to)),
      isGeneric: generic !== undefined || Boolean(around?.isGeneric), isPrivate: /\b(?:file)?private\b/.test(before) || Boolean(around?.isPrivate), isCompiled: answers(match.index), answers,
    })
  }
  return found
}

/** The Swift classes of all modules, and what finds one by its name. */
class Classes {
  readonly #classes: Type[] = []
  /** By every name one can be asked for. */
  readonly #named = new Map<string, Type[]>()
  readonly #extensions = new Map<string, Type[]>()
  readonly #aliases = new Map<string, string>()
  readonly #others = new Set<string>()

  constructor(modules: Module[]) {
    for (const module of modules) for (const [file, text] of module.files) {
      if (!file.endsWith('.swift') || typeof text !== 'string') continue
      if (/\b(?:class|extension|protocol)\b/.test(text)) for (const one of typesIn(module, file, text)) {
        if (one.isCompiled === false) continue
        if (one.kind === 'class') {
          this.#classes.push(one)
          for (const name of new Set([last(one.path), one.path, one.other ?? one.path])) this.#named.set(name, [...this.#named.get(name) ?? [], one])
        }
        else if (one.kind === 'extension') this.#extensions.set(last(one.path), [...this.#extensions.get(last(one.path)) ?? [], one])
        else this.#others.add(last(one.path))
      }
      if (text.includes('typealias')) for (const [, name, type] of blank(text).matchAll(/\btypealias\s+(\w+)\s*=\s*([\w.]+)/g)) this.#aliases.set(name!, last(type!))
    }
  }

  /** The class of a name: of the module itself, or else the only one there is. */
  find(name: string, module: string, not: Type[] = []): Type | undefined {
    const all = (this.#named.get(name) ?? []).filter(one => !not.includes(one)), own = all.filter(one => nameInSwift(one.module) === nameInSwift(module))
    if (own.length) return own.find(one => one.path === name || one.other === name) ?? own[0]
    return new Set(all.map(one => `${one.module}.${one.path}`)).size === 1 ? all[0] : undefined
  }
  named(name: string): Type | undefined { return this.#named.get(last(name))?.find(one => `${one.module}.${one.path}` === name) }
  get all(): readonly Type[] { return this.#classes }
  extensionsOf(one: Type): Type[] { return (this.#extensions.get(last(one.path)) ?? []).filter(other => other.module === one.module && (other.path === one.path || last(one.path) === other.path && !this.#named.get(other.path)!.some(that => that.module === one.module && that.path === other.path))) }
  /** Extensions of classes that aren't the project's. */
  get foreign(): Type[] { return [...this.#extensions].filter(([name]) => !this.#named.has(name) && !this.#others.has(name)).flatMap(([, all]) => all) }

  /** A class with those above it that are the project's, and the name of the first one that isn't. */
  chain(from: Type): { classes: Type[], root: string | undefined } {
    const classes = [from]
    for (;;) {
      const one = classes.at(-1)!
      let parent = one.parents[0]
      // `class Player: Core.Player` isn't its own superclass.
      if (parent && !this.find(parent, one.module, classes) && this.#aliases.has(parent)) parent = this.#aliases.get(parent)
      const above = parent ? this.find(parent, one.module, classes) : undefined
      if (above) classes.push(above)
      else return { classes, root: parent && !above && !this.#others.has(parent) ? parent : undefined }
    }
  }
}

interface Member { type: Type, name: string, at: number, words: string, wordsAt: number, isCompiled: boolean | undefined }

const attributes = String.raw`((?:(?:@\w+(?:\([^()]*\))?|(?:public|open|private|fileprivate|internal|package)(?:\(set\))?|weak|unowned(?:\(\w+\))?|lazy|final|override|dynamic|nonisolated(?:\(unsafe\))?|optional)\s+)*)`
const isForObjectiveC = (words: string, type: Type) => /@IB|@objc\b|@GKInspectable|@NSManaged/.test(words) || /@objc(?:Members)?\b/.test(type.words)

/** The declarations of a name among the members of one type. A name is a property's here, or with brackets a method's. */
function membersOf(type: Type, kind: 'var|let' | 'func', name = '\\w+'): Member[] {
  const inside = type.members(), found: Member[] = []
  for (const match of inside.matchAll(new RegExp(`${attributes}\\b(?<kind>${kind})\\s+\`?(?<name>${name})\\b\`?`, 'g'))) {
    const at = type.from + match.index + match[0].length
    found.push({ type, name: match.groups!.name!, at, words: `${match[1]}${match.groups!.kind}`, wordsAt: type.from + match.index, isCompiled: undefined })
  }
  // `@IBOutlet var one: UILabel!, two: UILabel!`
  if (!found.length && kind !== 'func') for (const match of inside.matchAll(new RegExp(`(@IB(?:Outlet|Inspectable)\\b[^\\n;{]*\\bvar\\b)[^\\n;{]*,\\s*(${name})\\s*:`, 'g'))) {
    found.push({ type, name: match[2]!, at: type.from + match.index + match[0].length - 1, words: match[1]!, wordsAt: type.from + match.index, isCompiled: undefined })
  }
  return found.map(one => ({ ...one, isCompiled: type.answers(one.at) })).filter(one => one.isCompiled !== false && !/\bstatic\b/.test(one.words))
}

/** Why nothing can give a property a value, if so. */
function fixed({ type, at, words, isCompiled }: Member): string | undefined {
  if (/\blet$/.test(words)) return 'it is a constant'
  if (!isCompiled) return 'only the compiler knows whether it is there'
  const { code } = type
  for (let i = at, depth = 0; i < type.to; i++) {
    const letter = code[i]!
    if ('([<'.includes(letter)) depth++
    else if (')]>'.includes(letter) && code[i - 1] !== '-') depth--
    if (depth) continue
    if (letter === '=' || letter === ';' || letter === ',' || letter === '\n' && !/^\s*\{/.test(code.slice(i))) return undefined
    if (letter === '{') return /(?:^|[\s}{;])(?:(?:nonmutating|mutating)\s+)?(?:set|willSet|didSet|_modify)\s*(?:\(\w+\)\s*)?\{/.test(ownMembers(code.slice(i + 1, endOf(code, i) - 1))) ? undefined : 'it only gives a value'
  }
  return undefined
}

interface Method { selector: string, labels: string, parameters: { label: string, type: string }[], result: string, reference: string }

/** What Objective-C calls a method, and how to name it in Swift. */
function methodOf(member: Member): Method | undefined {
  const { code } = member.type, open = member.at + /^\s*(?:<[^>(]*>\s*)?/.exec(code.slice(member.at, member.at + 200))![0].length
  if (code[open] !== '(') return undefined
  const { labels, end } = argumentsAt(code, open)
  // Objective-C gives one that waits or throws another name, which no file has.
  const [, effects, result = 'Void'] = /^\s*(async\b|throws\b)?[^{\n;]*?(?:\s*->\s*([^{\n;]+))?\s*(?=[{\n;}]|$)/.exec(code.slice(end, end + 400)) ?? []
  if (effects) return undefined
  const parameters = partsAt(code, open).parts.map(({ text }) => ({ label: /^\s*`?(\w+)/.exec(text)?.[1] ?? '_', type: text.replace(/^[^:]*:/, '').replace(/=[^]*$/, '').trim() }))
  const said = /@objc\s*\(\s*([\w:]+)\s*\)/.exec(member.words)?.[1]
  return { selector: said ?? selectorName(member.name, `(${labels})`), labels, parameters, result: result.trim(), reference: `${member.name}${labels && `(${labels})`}` }
}

/** Whether the rest of its file can't name a type, not even to extend it. */
const isHidden = (type: Type | undefined): boolean => Boolean(type?.around && (/\bprivate\b/.test(type.words) || isHidden(type.around)))

/** The words that let the classes below see what a class says of itself. */
const seen = (type: Type, isApp: boolean) => /\bopen\b/.test(type.words) && !isApp ? 'open ' : /\b(?:open|public)\b/.test(type.words) ? 'public ' : ''
/** Views and controllers, by the framework's class at the top. Only those are asked for an action that has no target. */
const isMadeByCoder = (root: string) => /(?:View|Controller|Control|Button|Label|Cell|Bar|Toolbar|Field|Switch|Slider|Stepper|Picker|Indicator|Well|Window)$/.test(root)

const isResponder = (root: string | undefined) => root !== undefined && (isMadeByCoder(root) || /(?:Responder|Application)$/.test(root))

/** How to make an object of a class that nothing here can make from its type, or why that isn't possible. */
function makerOf(chain: Type[], root: string): { maker?: string, isSegue?: true, problem?: string } {
  const [type] = chain as [Type, ...Type[]], name = type.path
  const inits = (one: Type) => [...one.members().matchAll(/((?:(?:@\w+(?:\([^()]*\))?|\w+)[ \t]+)*)\binit[?!]?\s*(?=\()/g)].map(match => (
    { words: match[1]!, labels: argumentsAt(one.code, one.from + match.index + match[0].length).labels }))
  // A class without an `init` of its own has those of the one above.
  let own: ReturnType<typeof inits> | undefined
  for (const one of chain) {
    const all = inits(one)
    own = own ?? (all.some(init => !/\bconvenience\b/.test(init.words)) ? all : undefined)
  }
  const has = (labels: string) => !own || own.some(init => init.labels === labels && !/\bprivate\b/.test(init.words))
  if (root === 'UIStoryboardSegue') return has('identifier:source:destination:') ? { maker: `${name}(identifier: $0, source: $1, destination: $2)`, isSegue: true } : { problem: 'it has no `init(identifier:source:destination:)`' }
  if (own && has('coder:')) return { maker: `${name}(coder: $0)` }
  if (/GestureRecognizer$/.test(root) && has('target:action:')) return { maker: `${name}(target: nil, action: nil)` }
  if (has('')) return { maker: `${name}()` }
  return { problem: 'it has no `init()` or `init(coder:)`' }
}

/**
 * Lets the storyboards and xibs of a project fill in its classes. An iPhone finds a class, a property and a method by their
 * names in Objective-C, which a browser doesn't have: so each class says itself which of its members a name stands for.
 * Only what a file uses is there, and in a class it stands on its last line, so that no line moves. The rest is in a file
 * of its own, `MobileOnWeb/Interface.swift`, that lists the classes. Gives the files as the page reads them.
 */
export function withInterface(modules: Module[], files: InterfaceFile[]): Map<InterfaceFile, string> {
  const made = new Map<InterfaceFile, string>()
  if (files.length) {
    const classes = new Classes(modules), all: { file: InterfaceFile, names: InterfaceNames }[] = []
    const code = modules.flatMap(module => [...module.files].flatMap(([name, text]) => name.endsWith('.swift') && typeof text === 'string' ? [text] : []))
    const moduleOf = new Map(modules.map(module => [module.name, module]))
    const compile = (one: InterfaceFile, setup: string[]) => {
      const named: ClassNamed = (name, module) => {
        const found = classes.find(name, module ?? one.module) ?? classes.find(name, one.module)
        return found && `${found.module}.${found.path}`
      }
      const title = basename(one.file).replace(/\.\w+$/, '')
      return compileInterface(one.xml, one.file, named, setup, code.some(text => text.includes(`"${title}"`)))
    }
    for (const file of files) {
      const found = compile(file, []), module = moduleOf.get(file.module)!, lose = (text: string) => { module.lost = [...module.lost ?? [], text] }
      if (typeof found === 'string') lose(`What is in \`${file.shown ?? file.file}\` is missing: ${found}.`)
      if (!found || typeof found === 'string') continue
      all.push({ file, names: found.names })
      for (const one of found.unsupported) lose(`\`${file.shown ?? file.file}\` has ${one}.`)
    }
    const setup = addNames(modules, classes, all.map(one => one.names))
    for (const { file } of all) {
      const found = compile(file, setup)
      if (found && typeof found !== 'string') made.set(file, found.json)
    }
  }
  for (const module of modules) for (const [name, text] of module.files) if (typeof text === 'string' && text.includes('@IB')) module.files.set(name, withoutOutlets(text))
  return made
}

const none = (): Used => ({ outlets: new Set(), actions: new Set(), attributes: new Set(), makers: new Set() })

/** Writes the names that files use into the code. Gives the types that list a module's classes. */
function addNames(modules: Module[], classes: Classes, all: InterfaceNames[]): string[] {
  const moduleOf = new Map(modules.map(module => [module.name, module])), used = new Map<string, Used>()
  const lose = (type: Type, text: string) => { const module = moduleOf.get(type.module)!; if (!module.lost?.includes(text)) module.lost = [...module.lost ?? [], text] }
  for (const { classes: some } of all) for (const [name, one] of some) {
    const sum = used.get(name) ?? none()
    for (const key of ['outlets', 'actions', 'attributes', 'makers'] as const) one[key].forEach(value => sum[key].add(value))
    used.set(name, sum)
  }
  const union = (key: 'attributes' | 'actions' | 'anyone') => new Set(all.flatMap(one => [...one[key]])), anyone = union('anyone')

  /** By class: the cases of its three members, by name. */
  const cases = new Map<Type, { values: Map<string, string>, actions: Map<string, string>, makers: Map<string, string> }>()
  const casesOf = (type: Type) => { let one = cases.get(type); if (!one) cases.set(type, one = { values: new Map(), actions: new Map(), makers: new Map() }); return one }
  const changes: { file: string, module: string, at: number, length: number, text: string }[] = []
  /** The bodies of a class: its own and those of its extensions. */
  const bodies = (type: Type) => [type, ...classes.extensionsOf(type)]
  /** Takes out what forbids code to use a member that is for Interface Builder alone. */
  const allow = ({ type, at, wordsAt }: Member) => {
    for (const match of type.code.slice(wordsAt, at).matchAll(/@available\s*\([^()]*\b(?:unavailable|obsoleted)\b[^()]*\)/g)) {
      const text = type.code.slice(wordsAt + match.index, wordsAt + match.index + match[0].length).replace(/[^\n]/g, ' ')
      if (!changes.some(one => one.module === type.module && one.file === type.file && one.at === wordsAt + match.index)) changes.push({ file: type.file, module: type.module, at: wordsAt + match.index, length: text.length, text })
    }
  }
  /** What stands at the end of a file: what an extension of a type can say, or without a type the function that is called. */
  const inFile = new Map<string, { type: Type, lines: string[], extensions: Map<string, { lines: string[], members: string[] }> }>()
  const endOfFile = (type: Type) => { const key = `${type.module}\n${type.file}`, one = inFile.get(key) ?? { type, lines: [], extensions: new Map() }; inFile.set(key, one); return one }
  const extensionIn = (type: Type, name: string) => { const { extensions } = endOfFile(type), one = extensions.get(name) ?? { lines: [], members: [] }; extensions.set(name, one); return one }
  const add = (lines: string[], line: string) => { if (!lines.includes(line)) lines.push(line) }
  let bridges = 0
  /** What a class does with a member. One that is private in another file is used by a method in that file, since an extension sees what is private in its file. */
  const using = (type: Type, member: Member, here: string, bridge: string, then: string, kept: Map<string, string>, name: string) => {
    if (kept.has(name)) return
    allow(member)
    const isShut = member.type.file !== type.file && /\b(?:file)?private\b(?!\()/.test(`${member.type.words} ${member.words}`)
    if (!isShut) return void kept.set(name, here)
    const method = `_interfaceBridge${++bridges}`
    extensionIn(member.type, member.type.path).members.push(bridge.replace('_bridge', method))
    kept.set(name, then.replace('_bridge', method))
  }
  const shown = (type: Type) => `\`${last(type.path)}\``

  const addValue = (chain: Type[], name: string) => {
    if (!/^\w+$/.test(name)) return
    for (const type of chain) for (const body of bodies(type)) for (const member of membersOf(body, 'var|let', name)) {
      if (!isForObjectiveC(member.words, body) || /\boverride\b/.test(member.words)) continue
      const why = fixed(member)
      if (why) lose(type, `\`${name}\` of ${shown(type)} gets no value from a storyboard or xib, because ${why}.`)
      else {
        // A property can be called `value`, or as a word of Swift.
        const set = `self.${name} = _interfaceValue(value, or: self.${name})`
        using(type, member, `${set}; return true`, `@MainActor func _bridge(_ value: Any?) { ${set} }`, '_bridge(value); return true', casesOf(type).values, name)
      }
      return
    }
  }
  const addAction = (chain: Type[], selector: string) => {
    for (const type of chain) for (const body of bodies(type)) for (const member of membersOf(body, 'func')) {
      if (!isForObjectiveC(member.words, body) || /\b(?:override|class)\b/.test(member.words)) continue
      const method = methodOf(member)
      if (method?.selector !== selector || method.parameters.length > 2) continue
      if (!member.isCompiled) lose(type, `\`${method.reference}\` of ${shown(type)} isn’t called by a storyboard or xib, because only the compiler knows whether it is there.`)
      else {
        const made = (owner: string) => `Selector(${JSON.stringify(selector)}, ${asOne(owner, chain.flatMap(bodies), member, method)})`
        using(type, member, `return ${made(last(type.path))}`, `@MainActor static func _bridge() -> Selector { ${made(body.path)} }`, 'return _bridge()', casesOf(type).actions, selector)
      }
      return
    }
  }
  const addMaker = (chain: Type[], selector: string) => {
    for (const type of chain) for (const body of bodies(type)) for (const member of membersOf(body, 'func')) {
      if (!/@IBSegueAction\b/.test(member.words)) continue
      const method = methodOf(member)
      if (method?.selector !== selector || !method.parameters.length) continue
      const given = method.parameters.map(({ label, type }, index) => `${label === '_' ? '' : `${label}: `}${index === 0 ? 'coder' : index === 2 || /^String\b/.test(type) ? asGiven('identifier', 'String?', type) : asGiven('sender', 'Any?', type)}`)
      const made = `self.${member.name}(${given.join(', ')})`
      using(type, member, `return .some(${made})`, `@MainActor func _bridge(_ coder: NSCoder, _ sender: Any?, _ identifier: String?) -> UIViewController? { ${made} }`, 'return .some(_bridge(coder, sender, identifier))', casesOf(type).makers, selector)
      return
    }
  }

  const known: { type: Type, name: string, text: string }[] = []
  for (const [name, { outlets, actions, attributes, makers }] of [...used].sort(([a], [b]) => a < b ? -1 : 1)) {
    const type = classes.named(name)!, { classes: chain, root } = classes.chain(type)
    if (!root) { lose(type, `${shown(type)} can’t be in a storyboard or xib here, because nothing says that it is a view, a controller or an \`NSObject\`.`); continue }
    // A private type inside of another one is named by an extension of that.
    const shut = type.isPrivate ? shutOne(type) : undefined
    if (type.isGeneric) lose(type, `${shown(type)} can’t be made from a storyboard or xib, because it is generic. A plain one is in its place.`)
    else if (!type.isCompiled) lose(type, `${shown(type)} can’t be made from a storyboard or xib, because only the compiler knows whether it is there.`)
    else if (isHidden(shut?.around)) lose(type, `${shown(type)} can’t be made from a storyboard or xib, because it is private inside of a private type.`)
    else {
      const { maker, isSegue, problem } = isMadeByCoder(root) ? {} : makerOf(chain, root)
      if (problem) lose(type, `${shown(type)} can’t be made from a storyboard or xib, because ${problem}.`)
      else known.push({ type, name, text: `_InterfaceClasses.${isSegue ? 'addSegue' : 'add'}(${JSON.stringify(name)}, ${type.path}.self)${maker ? ` { ${maker.includes('$') ? '' : '_ in '}${maker} }` : ''}` })
    }
    for (const one of [...outlets, ...attributes].sort()) addValue(chain, one)
    for (const one of actions) addAction(chain, one)
    for (const one of makers) addMaker(chain, one)
  }
  if (anyone.size) for (const type of classes.all) if (isResponder(classes.chain(type).root)) for (const one of anyone) addAction([type], one)

  for (const [type, { values, actions, makers }] of cases) {
    const words = seen(type, Boolean(moduleOf.get(type.module)!.isApp)), list = (some: Map<string, string>) => [...some].sort(([a], [b]) => a < b ? -1 : 1).map(([name, text]) => `case ${JSON.stringify(name)}: ${text}`).join('; ')
    const added = [
      ...values.size ? [`${words}override func _setInterfaceValue(_ value: Any?, forKey key: String) -> Bool { switch key { ${list(values)}; default: return super._setInterfaceValue(value, forKey: key) } }`] : [],
      ...actions.size ? [`${words}override class func _interfaceAction(_ name: String) -> Selector? { switch name { ${list(actions)}; default: return super._interfaceAction(name) } }`] : [],
      ...makers.size ? [`${words}override func _interfaceMakes(_ name: String, _ coder: NSCoder, _ sender: Any?, _ identifier: String?) -> UIViewController?? { switch name { ${list(makers)}; default: return super._interfaceMakes(name, coder, sender, identifier) } }`] : [],
    ].join('; ')
    if (added) changes.push({ file: type.file, module: type.module, at: type.to, length: 0, text: `${/[{;\n][ \t]*$/.test(type.code.slice(0, type.to)) ? '' : '; '}${added} ` })
  }

  // What the project adds to UIKit's own classes, and classes that only their own file can see, are listed in that file.
  const keys = new Set([...union('attributes')].map(last)), selectors = new Set([...union('actions'), ...anyone])
  for (const type of classes.foreign) {
    for (const member of membersOf(type, 'var|let')) {
      if (!keys.has(member.name) || !isForObjectiveC(member.words, type) || fixed(member)) continue
      allow(member)
      add(extensionIn(type, type.path).lines, `_InterfaceSetters.add(${JSON.stringify(member.name)}) { (object: ${type.path}, value: Any?) in object.${member.name} = _interfaceValue(value, or: object.${member.name}) }`)
    }
    if (selectors.size) for (const member of membersOf(type, 'func')) {
      const method = isForObjectiveC(member.words, type) && member.isCompiled ? methodOf(member) : undefined
      if (method && selectors.has(method.selector) && method.parameters.length <= 2 && !/\b(?:class|override)\b/.test(member.words)) {
        allow(member)
        add(extensionIn(type, type.path).lines, `_InterfaceSetters.add(Selector(${JSON.stringify(method.selector)}, ${asOne(type.path, classes.foreign.filter(one => one.path === type.path && one.module === type.module), member, method)}))`)
      }
    }
  }
  for (const { type, text } of known) if (type.isPrivate) {
    const owner = shutOne(type)?.around
    add(owner ? extensionIn(type, owner.path).lines : endOfFile(type).lines, text)
  }

  for (const { file, module, at, length, text } of changes.sort((a, b) => b.at - a.at)) {
    const { files } = moduleOf.get(module)!, now = files.get(file) as string
    files.set(file, now.slice(0, at) + text + now.slice(at + length))
  }
  const importsUIKit = (text: string) => blank(text).split('\n').some(line => importedModule(line) === 'UIKit')
  const touched = new Set([...changes.map(({ module, file }) => `${module}\n${file}`), ...inFile.keys()]), calls = new Map<string, string[]>()
  for (const [key, { type, lines, extensions }] of inFile) {
    const { files } = moduleOf.get(type.module)!, some = calls.get(type.module) ?? [], name = `_interfaceSetup${some.length + 1}`
    const all = [...lines], parts = [...extensions].map(([owner, { lines, members }]) => {
      if (lines.length) {
        // A number of its own: `UILabel` has what `UIView` has.
        const method = `_interfaceBridge${++bridges}`
        members = [...members, `@MainActor static func ${method}() { ${lines.join('; ')} }`]
        all.push(`${owner}.${method}()`)
      }
      return `extension ${owner} { ${members.join('; ')} }`
    })
    if (all.length) {
      calls.set(type.module, [...some, `${name}()`])
      parts.push(`@MainActor func ${name}() { ${all.join('; ')} }`)
    }
    files.set(type.file, `${(files.get(type.file) as string).replace(/\n?$/, '\n')}${parts.join('; ')}\n`)
    touched.add(key)
  }
  for (const key of touched) {
    const [name, file] = key.split('\n') as [string, string], { files } = moduleOf.get(name)!, text = files.get(file) as string
    if (!importsUIKit(text)) files.set(file, `${text.replace(/\n?$/, '\n')}import UIKit\n`)
  }
  return modules.flatMap(module => {
    const lines = [...known.filter(({ type }) => type.module === module.name && !type.isPrivate).map(one => one.text), ...calls.get(module.name) ?? []]
    if (!lines.length) return []
    const name = `_InterfaceSetup_${module.name.replace(/\W/g, '_')}`
    module.files.set('MobileOnWeb/Interface.swift', `import UIKit\n\npublic final class ${name}: _InterfaceSetup {\n    public static func _setUp() {\n${lines.map(line => `        ${line}\n`).join('')}    }\n}\n`)
    module.imports = [...new Set([...module.imports, 'UIKit'])].sort()
    return [`${nameInSwift(module.name)}.${name}`]
  })
}

/** The innermost type around a class, or itself, that is private. */
function shutOne(type: Type | undefined): Type | undefined { return !type || /\b(?:file)?private\b/.test(type.words) ? type : shutOne(type.around) }

/** `sender` and `identifier` as a method takes them. */
const asGiven = (name: string, type: string, wanted: string) => wanted === type || wanted === 'Any?' ? name : /[?!]$/.test(wanted) ? `${name} as? ${wanted.slice(0, -1)}` : wanted === 'Any' ? `${name} as Any` : wanted === 'String' ? `${name} ?? ""` : `${name} as! ${wanted}`

/** Names a method of a type. If there can be several with that name, its type says which one is meant: a name without labels stands for those with labels too, and UIKit's classes have many. */
function asOne(owner: string, bodies: Type[], member: Member, { labels, parameters, result, reference }: Method): string {
  const twins = bodies.flatMap(body => membersOf(body, 'func', member.name)).filter(one => one.at !== member.at || one.type !== member.type)
  const isMeant = !labels || twins.some(one => methodOf(one)?.labels === labels)
  return `${owner}.${reference}${isMeant ? ` as (${owner}) -> (${parameters.map(one => one.type.replace(/!$/, '?')).join(', ')}) -> ${result}` : ''}`
}
