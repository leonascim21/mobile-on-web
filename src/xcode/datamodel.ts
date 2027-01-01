import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { isWithin } from '../paths.ts'
import { type Element, readXML } from '../xml.ts'

export interface Attribute {
  kind: 'attribute'
  name: string
  /** As Xcode writes it: `Integer 16`, `String`, `Transformable`. */
  type: string
  isOptional: boolean
  isTransient: boolean
  isScalar: boolean
  defaultValue?: string
  customClass?: string
  transformer?: string
  /** What a derived attribute is made of when its object is saved. */
  derivation?: string
  hashModifier?: string
  renamingId?: string
}
export interface Relationship {
  kind: 'relationship'
  name: string
  destination: string
  inverse?: string
  isToMany: boolean
  isOrdered: boolean
  isOptional: boolean
  deleteRule: string
  minCount: number
  maxCount: number
  hashModifier?: string
  renamingId?: string
}
export interface FetchedProperty { kind: 'fetched', name: string, entity: string, predicate?: string }
export type Property = Attribute | Relationship | FetchedProperty
export interface Entity {
  name: string
  /** As in the model: `.Item`, `Item` or `Module.Item`. None for a plain `NSManagedObject`. */
  className?: string
  /** What Xcode writes for it. Without this the app has its own class, or none. */
  codeGen?: 'class' | 'category'
  parent?: string
  isAbstract: boolean
  properties: Property[]
  /** Properties that together are different in every object. */
  constraints: string[][]
  hashModifier?: string
  renamingId?: string
}
export interface Version {
  name: string
  entities: Entity[]
  configurations: { name: string, entities: string[] }[]
  templates: { name: string, entity: string, predicate?: string }[]
}
export interface DataModel { name: string, current: string, versions: Version[], /** Whether it is one `.xcdatamodel` without versions around it. */ isBare?: true }

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const named = (element: Element, name: string) => element.children.filter(one => one.name === name)
const isOn = (element: Element, name: string) => element.attributes.get(name) === 'YES'
/** The given ones that have a value. */
const some = <T extends Record<string, string | undefined>>(values: T) => Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as { [K in keyof T]?: string }

function readEntity(element: Element, file: string): Entity {
  const get = (one: Element, name: string) => {
    const value = one.attributes.get(name)
    if (!value) throw new Error(`${file}: <${one.name}> has no ${name}`)
    return value
  }
  const identity = (one: Element) => some({ hashModifier: one.attributes.get('versionHashModifier'), renamingId: one.attributes.get('elementID') })
  const attribute = (one: Element): Attribute => {
    const type = one.attributes.get('attributeType') ?? (one.name === 'composite' ? 'Composite' : 'Undefined'), scalar = one.attributes.get('usesScalarValueType')
    return {
      kind: 'attribute', name: get(one, 'name'), type, isOptional: isOn(one, 'optional'), isTransient: isOn(one, 'transient'),
      // Models from before Xcode asked say nothing. A date is only a number where that is wanted.
      isScalar: scalar ? scalar === 'YES' : type !== 'Date',
      ...some({
        defaultValue: type === 'Date' ? one.attributes.get('defaultDateTimeInterval') : undefined, customClass: one.attributes.get('customClassName'),
        transformer: one.attributes.get('valueTransformerName'), derivation: isOn(one, 'derived') ? one.attributes.get('derivationExpression') : undefined,
      }),
      // An empty text is a default as well.
      ...type !== 'Date' && one.attributes.has('defaultValueString') ? { defaultValue: one.attributes.get('defaultValueString')! } : {}, ...identity(one),
    }
  }
  const properties = element.children.flatMap((one): Property[] => {
    if (one.name === 'attribute' || one.name === 'composite') return [attribute(one)]
    if (one.name === 'relationship') {
      return [{
        kind: 'relationship', name: get(one, 'name'), destination: get(one, 'destinationEntity'), ...some({ inverse: one.attributes.get('inverseName') }),
        isToMany: isOn(one, 'toMany'), isOrdered: isOn(one, 'ordered'), isOptional: isOn(one, 'optional'), deleteRule: one.attributes.get('deletionRule') ?? 'Nullify',
        minCount: Number(one.attributes.get('minCount') ?? 0), maxCount: Number(one.attributes.get('maxCount') ?? 0), ...identity(one),
      }]
    }
    const request = one.name === 'fetchedProperty' && named(one, 'fetchRequest')[0]
    return request ? [{ kind: 'fetched', name: get(one, 'name'), entity: get(request, 'entity'), ...some({ predicate: request.attributes.get('predicateString') }) }] : []
  })
  const codeGen = element.attributes.get('codeGenerationType'), className = element.attributes.get('representedClassName')
  return {
    name: get(element, 'name'), ...className && className !== 'NSManagedObject' ? { className } : {}, ...codeGen === 'class' || codeGen === 'category' ? { codeGen } : {},
    ...some({ parent: element.attributes.get('parentEntity') }), isAbstract: isOn(element, 'isAbstract'), properties,
    constraints: named(element, 'uniquenessConstraints').flatMap(all => named(all, 'uniquenessConstraint'))
      .map(one => named(one, 'constraint').map(part => get(part, 'value'))).filter(one => one.length),
    ...identity(element),
  }
}

function readVersion(folder: string, whole?: string): Version {
  const file = join(folder, 'contents')
  // Until 2011 Xcode kept a model in files of its own format.
  if (!existsSync(file)) throw new Error(existsSync(join(folder, 'elements')) ? `${basename(folder)} is in the format of an old Xcode. Open it once in a newer one, so that it is saved again` : `${basename(folder)} has no contents`)
  if (whole && !isWithin(file, whole)) throw new Error(`${basename(folder)} leads to a file that isn’t its own`)
  const model = readXML(readFileSync(file, 'utf8'), `${basename(folder)}/contents`)
  if (model.name !== 'model') throw new Error(`${basename(folder)}/contents is no data model`)
  return {
    name: basename(folder, '.xcdatamodel'), entities: named(model, 'entity').map(one => readEntity(one, `${basename(folder)}/contents`)),
    configurations: named(model, 'configuration').map(one => ({ name: one.attributes.get('name') ?? '', entities: named(one, 'memberEntity').map(member => member.attributes.get('name') ?? '') })),
    templates: named(model, 'fetchRequest').map(one => ({ name: one.attributes.get('name') ?? '', entity: one.attributes.get('entity') ?? '', ...some({ predicate: one.attributes.get('predicateString') }) })),
  }
}

/** Reads a data model made in Xcode: an `.xcdatamodeld` with its versions, or a bare `.xcdatamodel`. Nothing of it is from outside of `whole`, the folder of a package or pod. */
export function readDataModel(path: string, whole?: string): DataModel {
  if (extname(path) === '.xcdatamodel') {
    const only = readVersion(path, whole)
    return { name: only.name, current: only.name, versions: [only], isBare: true }
  }
  const folders = readdirSync(path).filter(name => extname(name) === '.xcdatamodel').sort((a, b) => compare(basename(a, '.xcdatamodel'), basename(b, '.xcdatamodel')))
  if (!folders.length) throw new Error(`${basename(path)} has no model in it`)
  // Only this file, which Finder doesn't show, says which one counts. Xcode writes it from the second version on.
  const note = join(path, '.xccurrentversion')
  let current: string | undefined
  if (existsSync(note) && (!whole || isWithin(note, whole))) {
    const [, name] = /<key>_XCCurrentVersionName<\/key>\s*<string>([^<]*)<\/string>/.exec(readFileSync(note, 'utf8')) ?? []
    current = name && readXML(`<name>${name}</name>`, note).text
  }
  if (!current || !folders.includes(current)) current = folders.at(-1)!
  return { name: basename(path, '.xcdatamodeld'), current: basename(current, '.xcdatamodel'), versions: folders.map(name => readVersion(join(path, name), whole)) }
}
