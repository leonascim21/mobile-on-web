import { basename } from 'node:path'
import { blank } from '../swift.ts'
import { type Attribute, type DataModel, type Entity, type Property, readDataModel, type Version } from '../xcode/datamodel.ts'
import { compiledLines } from './conditions.ts'
import { endOf, ownMembers } from './edits.ts'
import type { Source } from './modules.ts'
import { asOnPhone, managedMembers } from './source.ts'

type Files = Map<string, string | Uint8Array>

/** A class of the module's own that can be an entity's. */
interface OwnClass {
  /** As Swift calls it, with the types it is inside of. */
  name: string
  /** The name for Objective-C, from `@objc(Name)`, which is the one a model has. */
  objcName?: string
  parent?: string
  /** Its Core Data properties that other files see, with their names in the model. */
  managed: Map<string, string>
  /** What nothing else in it can be called: its properties and its functions without arguments, with `static ` before those of the type itself. */
  members: Set<string>
  isPrivate: boolean
  isIdentifiable: boolean
}

/** The classes a module declares, with what its extensions add to them. What another system is meant to have isn't there. */
function classesIn(files: Files, flags: Set<string>, others: Set<string>): Map<string, OwnClass> {
  const found = new Map<string, OwnClass>(), extensions: { name: string, add: (one: OwnClass) => void }[] = []
  for (const [file, text] of files) {
    if (!file.endsWith('.swift') || typeof text !== 'string' || !/\bclass\b|\bextension\b/.test(text)) continue
    const code = blank(text)
    const isCompiled = /^\s*#\s*if\b/m.test(code) ? compiledLines(blank(asOnPhone(text)).split('\n'), flags, module => others.has(module)) : []
    const types = [...code.matchAll(/\b(class|extension|struct|enum|actor)\s+(?!(?:func|var|let|subscript)\b)([\w.]+)([^{};]*)\{/g)]
      .map(match => ({ at: match.index, kind: match[1]!, name: match[2]!, rest: match[3]!, from: match.index + match[0].length, end: endOf(code, match.index + match[0].length - 1) }))
    for (const { at, kind, name, rest, from, end } of types) {
      if ((kind !== 'class' && kind !== 'extension') || isCompiled[code.slice(0, at).split('\n').length - 1] === false) continue
      const words = /(?:@\w+(?:\([^()]*\))?\s+|\b(?:public|open|internal|private|fileprivate|package|final|nonisolated)\s+)*$/.exec(code.slice(Math.max(0, at - 400), at))![0]
      const body = ownMembers(code.slice(from, end - 1)), list = rest.replace(/<[^<>]*>/g, '').replace(/\bwhere\b.*$/s, '').split(':')[1]?.split(',').map(one => one.trim().replace(/^@\w+\s+/, '')) ?? []
      const add = (one: OwnClass) => {
        for (const { kind, name, named, isPrivate } of managedMembers(body)) if (kind === 'var' && !isPrivate && !/\bprivate\b/.test(words)) one.managed.set(name, named ?? name)
        for (const { index, 1: kind, 2: member, 3: isPlain } of body.matchAll(/\b(var|let|func)\s+`?(\w+)`?(?:\s*(?:<[^()]*>\s*)?(\(\s*\)))?/g)) {
          // Swift tells `history(for:)` from a property `history`, and a type's own from its objects'.
          if (kind === 'func' && !isPlain) continue
          const isStatic = /\b(?:static|class)\s+(?:(?:@\w+(?:\([^()]*\))?|\w+(?:\(\w+\))?)\s+)*$/.test(body.slice(Math.max(0, index - 200), index))
          one.members.add(`${isStatic ? 'static ' : ''}${member}`)
        }
        one.isIdentifiable ||= list.includes('Identifiable')
      }
      const path = [...types.filter(one => one.at < at && one.end > at).map(one => one.name), name].join('.')
      if (kind === 'extension') { extensions.push({ name: path, add }); continue }
      const objcName = /@objc\s*\(\s*(\w+)\s*\)/.exec(words)?.[1]
      const one: OwnClass = { name: path, ...objcName ? { objcName } : {}, ...list[0] ? { parent: list[0] } : {}, managed: new Map(), members: new Set(), isPrivate: /\b(?:file)?private\b/.test(words), isIdentifiable: false }
      add(one)
      found.set(path, one)
    }
  }
  for (const { name, add } of extensions) {
    const one = found.get(name)
    // One of a class that Xcode makes stands alone.
    if (one) add(one)
    else {
      const made: OwnClass = { name, managed: new Map(), members: new Set(), isPrivate: false, isIdentifiable: false }
      add(made)
      const known = found.get(` ${name}`)
      found.set(` ${name}`, known ? { ...made, managed: new Map([...known.managed, ...made.managed]), members: new Set([...known.members, ...made.members]), isIdentifiable: known.isIdentifiable || made.isIdentifiable } : made)
    }
  }
  return found
}

/** A text as Swift writes it. */
export const literal = (text: string) => `"${text.replace(/[\\"]/g, '\\$&').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, letter => `\\u{${letter.codePointAt(0)!.toString(16)}}`)}"`
const reserved = new Set(('associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var '
  + 'break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self Self throw throws true try').split(' '))
const isName = (text: string) => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(text)
export const identifier = (name: string) => (reserved.has(name) ? `\`${name}\`` : name)
const capital = (name: string) => name[0]!.toUpperCase() + name.slice(1)
/** As the browser's Core Data looks for it. */
const plain = (name: string) => [...name].map(letter => (/[\p{L}\p{N}_]/u.test(letter) ? letter : '_')).join('')
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

const numbers: Record<string, string> = { 'Integer 16': 'Int16', 'Integer 32': 'Int32', 'Integer 64': 'Int64', Double: 'Double', Float: 'Float', Boolean: 'Bool' }
const values: Record<string, string> = { String: 'String?', Decimal: 'NSDecimalNumber?', Binary: 'Data?', UUID: 'UUID?', URI: 'URL?', 'Object ID': 'NSManagedObjectID?', Composite: '[String: Any]?' }
const attributeTypes: Record<string, string> = {
  'Integer 16': 'integer16', 'Integer 32': 'integer32', 'Integer 64': 'integer64', Decimal: 'decimal', Double: 'double', Float: 'float', String: 'string', Boolean: 'boolean',
  Date: 'date', Binary: 'binaryData', UUID: 'UUID', URI: 'URI', Transformable: 'transformable', 'Object ID': 'objectID', Composite: 'composite',
}
const deleteRules: Record<string, string> = { Cascade: 'cascade', Deny: 'deny', 'No Action': 'noAction' }

/** What a value is that is in the model as a class: `.Photo` and `Photo` are the module's own, `CoreLocation.CLLocation` another's. */
function customType(attribute: Attribute, module: string): { type: string, from?: string } {
  const text = attribute.customClass?.replace(/^\./, '') ?? ''
  if (/^\w+$/.test(text)) return { type: text }
  const [, from, name] = /^(\w+)\.(\w+)$/.exec(text) ?? []
  if (name) return { type: name, ...from !== module ? { from } : {} }
  return { type: /^\[[\w.\[\]:?, ]+\]$/.test(text) ? text : 'NSObject' }
}

function typeOf(attribute: Attribute, module: string): string | undefined {
  if (attribute.type in numbers) return attribute.isScalar ? numbers[attribute.type] : 'NSNumber?'
  if (attribute.type === 'Date') return attribute.isScalar ? 'TimeInterval' : 'Date?'
  return attribute.type === 'Transformable' ? `${customType(attribute, module).type}?` : values[attribute.type]
}

function defaultOf({ type, defaultValue: text }: Attribute): string | undefined {
  if (text === undefined) return undefined
  const number = Number(text), isNumber = text.trim() !== '' && Number.isFinite(number)
  if (type.startsWith('Integer')) return /^-?\d+$/.test(text) ? `Int64(${BigInt.asIntN(64, BigInt(text))})` : isNumber ? `Int64(${Math.trunc(number)})` : undefined
  if (type === 'Double' || type === 'Float') return isNumber ? `Double(${number})` : undefined
  if (type === 'Date') return isNumber ? `Date(timeIntervalSinceReferenceDate: ${number})` : undefined
  if (type === 'Boolean') return String(/^(?:YES|TRUE|1)$/i.test(text))
  if (type === 'String' || type === 'Decimal' && isNumber) return literal(text)
  if (type === 'UUID') return `UUID(uuidString: ${literal(text)})`
  return type === 'URI' ? `URL(string: ${literal(text)})` : undefined
}

export interface ModelCode {
  /** Swift files, by their place in the module. */
  files: Map<string, string>
  /** What stands in the site for each compiled model an app asks its bundle for: `Name.momd/Version.mom`, with the module that has it. */
  markers: Map<string, string>
}

/**
 * The Swift that Xcode writes for data models, and the models themselves for the browser's Core Data. Without an
 * Objective-C runtime nothing finds a class or a key path by its name, so each entity says which are its own.
 */
export function dataModelCode(models: DataModel[], module: string, sources: Files, { flags = new Set<string>(), others = new Set<string>() } = {}): ModelCode {
  const own = classesIn(sources, flags, others), files = new Map<string, string>(), markers = new Map<string, string>()
  const wantsVersions = [...sources.values()].some(text => typeof text === 'string' && /\.mom\b|"mom"|\bNSMigrationManager\b|\bNSMappingModel\b|\bNSStagedMigrationManager\b/.test(text))
  const sorted = [...models].sort((a, b) => compare(a.name, b.name)), made = new Map<string, { entity: Entity, model: DataModel }>()

  /** The name of an entity's class without the module, or nothing where that is another one. */
  const bare = ({ className = '' }: Entity) => {
    const [from, name] = className.split('.').length > 1 ? [className.slice(0, className.lastIndexOf('.')), className.slice(className.lastIndexOf('.') + 1)] : ['', className]
    return from && from !== module && others.has(from) || !isName(name) ? undefined : name
  }
  // An extension of a class that isn't there has a key of its own. Xcode makes a class whether or not another type has one of that name inside it.
  const classes = [...own].filter(([key]) => !key.startsWith(' ')).map(([, one]) => one)
  const declared = (name: string, orInside = true) => classes.filter(one => one.objcName === name || one.name === name || orInside && one.parent && one.name.endsWith(`.${name}`))
    .sort((a, b) => Number(b.objcName === name) - Number(a.objcName === name) || Number(b.name === name) - Number(a.name === name))[0]
  /** An entity's class in Swift: one the module declares, or one that is made here. */
  const classOf = (entity: Entity | undefined): string | undefined => {
    const name = entity && bare(entity), mine = name && !made.has(name) ? declared(name) : undefined
    return mine ? mine.isPrivate ? undefined : mine.name : name && made.has(name) ? name : undefined
  }
  const currentOf = (model: DataModel) => model.versions.find(one => one.name === model.current)!
  for (const model of sorted) for (const entity of currentOf(model).entities) {
    const name = bare(entity)
    if (entity.codeGen === 'class' && name && !declared(name, false) && !made.has(name)) made.set(name, { entity, model })
  }

  for (const model of sorted) {
    const version = currentOf(model), byName = new Map(version.entities.map(entity => [entity.name, entity])), imports = new Set(['CoreData', 'Foundation', 'UIKit'])
    const above = (entity: Entity) => (entity.parent ? byName.get(entity.parent) : undefined)
    const parentsOf = (entity: Entity): Entity[] => {
      const list: Entity[] = []
      for (let one = above(entity); one && !list.includes(one); one = above(one)) list.push(one)
      return list
    }
    /** What the class or its extensions in the app's code already have. */
    const written = (name: string) => [own.get(name), own.get(` ${name}`)].filter(one => one !== undefined)
    const isOwn = (entity: Entity) => entity.codeGen !== undefined && classOf(entity) !== undefined && made.get(bare(entity)!)?.entity === entity || entity.codeGen === 'category' && classOf(entity) !== undefined
    /** The properties that are written here, with their types. */
    const typed = (entity: Entity, property: Property): string | undefined => {
      const name = classOf(entity)
      if (!isOwn(entity) || !isName(property.name) || written(name!).some(one => one.members.has(property.name))) return undefined
      if (property.kind === 'fetched') return '[Any]'
      if (property.kind === 'attribute') return typeOf(property, module)
      return property.isToMany ? property.isOrdered ? 'NSOrderedSet?' : 'NSSet?' : `${classOf(byName.get(property.destination)) ?? 'NSManagedObject'}?`
    }

    let text = ''
    for (const entity of version.entities) {
      const name = classOf(entity)
      if (!name || !isOwn(entity)) continue
      if (made.get(name)?.entity === entity) text += `\nnonisolated public class ${identifier(name)}: ${classOf(above(entity)) ?? 'NSManagedObject'}, @unchecked Sendable {}\n`
      text += `\nnonisolated extension ${identifier(name)} {\n`
      if (!written(name).some(one => one.members.has('static fetchRequest'))) text += `    @nonobjc public class func fetchRequest() -> NSFetchRequest<${name}> { NSFetchRequest<${name}>(entityName: ${literal(entity.name)}) }\n`
      const accessors: string[] = []
      for (const property of entity.properties) {
        const type = typed(entity, property)
        if (!type) continue
        const from = property.kind === 'attribute' && property.type === 'Transformable' && customType(property, module).from
        if (from) imports.add(from)
        text += property.kind === 'fetched' ? `    public var ${identifier(property.name)}: [Any] { value(forKey: ${literal(property.name)}) as? [Any] ?? [] }\n` : `    @NSManaged public var ${identifier(property.name)}: ${type}\n`
        if (property.kind !== 'relationship' || !property.isToMany) continue
        const { name: key, isOrdered } = property, big = capital(key), one = classOf(byName.get(property.destination)) ?? 'NSManagedObject', all = isOrdered ? 'NSOrderedSet' : 'NSSet'
        accessors.push(...isOrdered ? [
          `insertObject:in${big}AtIndex:|insertInto${big}(_ value: ${one}, at idx: Int)`, `removeObjectFrom${big}AtIndex:|removeFrom${big}(at idx: Int)`,
          `insert${big}:atIndexes:|insertInto${big}(_ values: [${one}], at indexes: NSIndexSet)`, `remove${big}AtIndexes:|removeFrom${big}(at indexes: NSIndexSet)`,
          `replaceObjectIn${big}AtIndex:withObject:|replace${big}(at idx: Int, with value: ${one})`, `replace${big}AtIndexes:with${big}:|replace${big}(at indexes: NSIndexSet, with values: [${one}])`,
        ] : [], `add${big}Object:|addTo${big}(_ value: ${one})`, `remove${big}Object:|removeFrom${big}(_ value: ${one})`, `add${big}:|addTo${big}(_ values: ${all})`, `remove${big}:|removeFrom${big}(_ values: ${all})`)
      }
      text += accessors.map(one => one.split('|')).map(([selector, signature]) => `    @objc(${selector}) @NSManaged public func ${signature}\n`).join('')
      text += '}\n'
      // By identity or by an attribute called `id`. The classes below it have that from it.
      if (![entity, ...parentsOf(entity)].some(one => { const name = classOf(one); return name && (one !== entity && isOwn(one) || written(name).some(mine => mine.isIdentifiable)) })) text += `nonisolated extension ${identifier(name)}: Identifiable {}\n`
    }

    /** The names of a class's properties with their names in the model, those of the classes above it included. */
    const keysOf = (name: string | undefined, seen = new Set<string>()): Map<string, string> => {
      if (!name || seen.has(name)) return new Map()
      seen.add(name)
      const entity = version.entities.find(one => classOf(one) === name), mine = own.get(name)
      const above = mine?.parent ? own.has(mine.parent) || !made.has(mine.parent) ? declared(mine.parent)?.name : mine.parent : entity && made.get(name)?.entity === entity ? classOf(byName.get(entity.parent ?? '')) : undefined
      const keys = keysOf(above, seen)
      for (const one of written(name)) for (const [property, key] of one.managed) keys.set(property, key)
      if (entity) for (const property of entity.properties) if (property.kind !== 'fetched' && typed(entity, property)) keys.set(property.name, property.name)
      return keys
    }

    const typeName = `_SwiftUIWebCoreDataModel_${plain(model.name)}`
    text += `\nnonisolated public enum ${typeName}: _GeneratedCoreDataModel {\n    public static let model: NSManagedObjectModel = ._generated(name: ${literal(model.name)}, entities: [${version.entities.map((_, index) => `entity${index}()`).join(', ')}]`
    text += `${configurationsOf(version)}, currentVersion: ${literal(version.name)}, module: ${literal(module)}${templatesOf(version)})\n`
    version.entities.forEach((entity, index) => {
      const name = classOf(entity)
      text += describe(entity, index, module, name ? `${name}.self` : 'nil', name ? keysOf(name) : new Map(), name)
    })
    text += '}\n'

    const earlier = wantsVersions ? model.versions.filter(one => one !== version) : []
    for (const one of earlier) {
      text += `\nnonisolated public enum ${typeName}__${plain(one.name)}: _GeneratedCoreDataModel {\n    public static let model: NSManagedObjectModel = ._generatedVersion(${literal(one.name)}, of: ${literal(model.name)}, entities: [${one.entities.map((_, index) => `entity${index}()`).join(', ')}]${configurationsOf(one)}, module: ${literal(module)})\n`
      one.entities.forEach((entity, index) => { text += describe(entity, index, module, 'NSManagedObject.self', new Map()) })
      text += '}\n'
    }
    files.set(`MobileOnWeb/CoreData/${model.name}.swift`, `// What Xcode makes of the data model ${model.name}.\n${[...imports].sort(compare).map(name => `import ${name}\n`).join('')}${text}`)
    if (model.isBare) markers.set(`${model.name}.mom`, module)
    else for (const one of model.versions) markers.set(`${model.name}.momd/${one.name}.mom`, module)
  }
  if (!sorted.length) return { files, markers }

  const all = sorted.map(model => `_SwiftUIWebCoreDataModel_${plain(model.name)}`)
  const versions = wantsVersions ? sorted.flatMap((model, index) => model.versions.filter(one => one.name !== model.current).map(one => `${all[index]}__${plain(one.name)}`)) : []
  files.set('MobileOnWeb/CoreData/All models.swift', `import CoreData\n\nnonisolated public enum _SwiftUIWebCoreDataModels: _GeneratedCoreDataModelIndex {\n    public static var models: [any _GeneratedCoreDataModel.Type] { [${all.map(name => `${name}.self`).join(', ')}] }\n`
    + `    public static var versions: [any _GeneratedCoreDataModel.Type] { [${versions.map(name => `${name}.self`).join(', ')}] }\n}\n`)
  return { files, markers }
}

/** Adds the Swift for a module's data models to it. One that can't be read is a line for the report. */
export function withDataModels(module: Source, all: Set<string>): void {
  const models: DataModel[] = [], name = module.name.replaceAll('-', '_'), lost: string[] = []
  for (const [place, folder] of module.dataModels ?? []) {
    try {
      const model = readDataModel(folder, module.from?.folder)
      if (models.some(one => plain(one.name) === plain(model.name))) throw new Error('there is another one with that name')
      models.push(model)
    } catch (error) { lost.push(`The data model \`${place}\` is missing: ${(error as Error).message.replace(`${basename(folder)}: `, '')}.`) }
  }
  if (lost.length) module.lost = [...module.lost ?? [], ...lost]
  if (!models.length) return
  const others = new Set([...all].filter(one => one !== module.name).map(one => one.replaceAll('-', '_')))
  const flags = new Set(module.settings.flatMap(one => /^\.define\("(\w+)"/.exec(one)?.[1] ?? []))
  const { files, markers } = dataModelCode(models, name, module.files, { flags, others })
  for (const [file, text] of files) module.files.set(file, text)
  module.imports = [...new Set([...module.imports, 'CoreData', 'Foundation', 'UIKit'])].sort()
  if (module.isApp || module.isPod) { module.compiledModels = markers; return }
  // As resources of the package, so that its code still has a `Bundle.module` to look in.
  const folders = new Set<string>()
  for (const [file, text] of markers) {
    module.files.set(`MobileOnWeb/CoreData/${file}`, text)
    folders.add(file.split('/')[0]!)
  }
  module.resources.push(...[...folders].map(one => `.copy(${JSON.stringify(`MobileOnWeb/CoreData/${one}`)})`))
}

const configurationsOf = ({ configurations }: Version) => configurations.length ? `, configurations: [${configurations.map(one => `${literal(one.name)}: [${one.entities.map(literal).join(', ')}]`).join(', ')}]` : ''
const templatesOf = ({ templates }: Version) => templates.length ? `, templates: [${templates.map(one => `(name: ${literal(one.name)}, entity: ${literal(one.entity)}, predicate: ${one.predicate === undefined ? 'nil' : literal(one.predicate)})`).join(', ')}]` : ''

/** One entity, as a function of its own: Swift takes long for a big list of them. */
function describe(entity: Entity, index: number, module: string, type: string, keys: Map<string, string>, name = ''): string {
  const given = (values: Record<string, string | undefined>) => Object.entries(values).filter(([, value]) => value !== undefined).map(([label, value]) => `, ${label}: ${value}`).join('')
  const text = (value: string | undefined) => (value === undefined ? undefined : literal(value))
  const properties = entity.properties.map(one => {
    if (one.kind === 'fetched') return `NSFetchedPropertyDescription._generated(${literal(one.name)}, entity: ${literal(one.entity)}, predicate: ${text(one.predicate) ?? 'nil'})`
    const identity = { hashModifier: text(one.hashModifier), renamingIdentifier: text(one.renamingId) }
    if (one.kind === 'attribute') {
      return `NSAttributeDescription._generated(${literal(one.name)}, .${attributeTypes[one.type] ?? 'undefined'}AttributeType, optional: ${one.isOptional}`
        + given({ transient: one.isTransient ? 'true' : undefined, defaultValue: defaultOf(one), ...identity, transformer: text(one.transformer), valueClass: text(one.customClass), derivation: text(one.derivation) }) + ')'
    }
    return `NSRelationshipDescription._generated(${literal(one.name)}, destination: ${literal(one.destination)}, inverse: ${text(one.inverse) ?? 'nil'}, toMany: ${one.isToMany}, ordered: ${one.isOrdered}, optional: ${one.isOptional}, `
      + `deleteRule: .${deleteRules[one.deleteRule] ?? 'nullify'}DeleteRule, minCount: ${one.minCount}, maxCount: ${one.maxCount}${given(identity)})`
  })
  const paths = [...keys].map(([property, key]) => `\\${name}.${identifier(property)}: ${literal(key)}`)
  return `    private static func entity${index}() -> NSEntityDescription {
        let properties: [NSPropertyDescription] = [${properties.map(one => `\n            ${one},`).join('')}${properties.length ? '\n        ' : ''}]
        let keyPaths: [AnyKeyPath: String] = [${paths.length ? `${paths.map(one => `\n            ${one},`).join('')}\n        ` : ':'}]
        return NSEntityDescription._generated(${literal(entity.name)}, className: ${literal(entity.className ?? 'NSManagedObject')}, class: ${type}, module: ${literal(module)}, parent: ${text(entity.parent) ?? 'nil'}, isAbstract: ${entity.isAbstract}, properties: properties, keyPaths: keyPaths${given({
    hashModifier: text(entity.hashModifier), renamingIdentifier: text(entity.renamingId), uniqueness: entity.constraints.length ? `[${entity.constraints.map(one => `[${one.map(literal).join(', ')}]`).join(', ')}]` : undefined })})
    }
`
}
