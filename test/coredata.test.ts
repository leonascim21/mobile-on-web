import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { dataModelCode } from '../src/generate/coredata.ts'
import { type DataModel, readDataModel } from '../src/xcode/datamodel.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))

const model = (inside: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<model type="com.apple.IDECoreDataModeler.DataModel" documentVersion="1.0">${inside}</model>`
const write = (path: string, text: string) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text) }
const note = (name: string) => `<plist version="1.0"><dict><key>_XCCurrentVersionName</key>\n<string>${name}</string></dict></plist>`
const read = (inside: string, name = 'Model'): DataModel => {
  write(`${name}.xcdatamodeld/${name}.xcdatamodel/contents`, model(inside))
  return readDataModel(join(folder, `${name}.xcdatamodeld`))
}
const entity = (name: string, inside = '', more = `representedClassName=".${name}" codeGenerationType="class"`) => `<entity name="${name}" ${more} syncable="YES">${inside}</entity>`
const swift = (one: DataModel, code: Record<string, string> = {}, options = {}) => dataModelCode([one], 'App', new Map(Object.entries(code)), options).files.get(`MobileOnWeb/CoreData/${one.name}.swift`)!

test('knows which version of a data model counts', () => {
  for (const name of ['Model', 'Model 2', 'Model 10']) write(`Model.xcdatamodeld/${name}.xcdatamodel/contents`, model(entity(name.replace(' ', ''))))
  const path = join(folder, 'Model.xcdatamodeld'), current = () => readDataModel(path).current
  expect(readDataModel(path).versions.map(one => one.name)).toEqual(['Model', 'Model 10', 'Model 2'])
  expect(current()).toBe('Model 2')
  write('Model.xcdatamodeld/.xccurrentversion', note('Model 10.xcdatamodel'))
  expect(current()).toBe('Model 10')
  write('Model.xcdatamodeld/.xccurrentversion', note('Gone.xcdatamodel'))
  expect(current()).toBe('Model 2')
  write('Alone.xcdatamodel/contents', model(entity('A')))
  expect(readDataModel(join(folder, 'Alone.xcdatamodel'))).toMatchObject({ name: 'Alone', current: 'Alone', isBare: true, versions: [{ name: 'Alone' }] })
})

test('reads what a data model says', () => {
  const one = read(`${entity('Item', `
    <attribute name="name" attributeType="String" defaultValueString="&quot;a&quot; &#38; b" elementID="title"/>
    <attribute name="made" optional="YES" attributeType="Date" defaultDateTimeInterval="60" usesScalarValueType="NO"/>
    <attribute name="search" optional="YES" attributeType="String" derived="YES" derivationExpression="canonical:(name)"/>
    <relationship name="tags" optional="YES" toMany="YES" deletionRule="Cascade" ordered="YES" destinationEntity="Tag" inverseName="item" inverseEntity="Tag"/>
    <uniquenessConstraints><uniquenessConstraint><constraint value="name"/><constraint value="made"/></uniquenessConstraint></uniquenessConstraints>`)}
    ${entity('Tag', '<relationship name="item" optional="YES" maxCount="1" deletionRule="Nullify" destinationEntity="Item" inverseName="tags"/>', 'representedClassName="NSManagedObject" parentEntity="Item" isAbstract="YES"')}
    <configuration name="Cloud"><memberEntity name="Item"/></configuration><fetchRequest name="all" entity="Item" predicateString="name != nil"/>
    <elements><element name="Item" positionX="0"/></elements>`)
  expect(one.versions[0]).toEqual({
    name: 'Model', configurations: [{ name: 'Cloud', entities: ['Item'] }], templates: [{ name: 'all', entity: 'Item', predicate: 'name != nil' }],
    entities: [
      {
        name: 'Item', className: '.Item', codeGen: 'class', isAbstract: false, constraints: [['name', 'made']],
        properties: [
          { kind: 'attribute', name: 'name', type: 'String', isOptional: false, isTransient: false, isScalar: true, defaultValue: '"a" & b', renamingId: 'title' },
          { kind: 'attribute', name: 'made', type: 'Date', isOptional: true, isTransient: false, isScalar: false, defaultValue: '60' },
          { kind: 'attribute', name: 'search', type: 'String', isOptional: true, isTransient: false, isScalar: true, derivation: 'canonical:(name)' },
          { kind: 'relationship', name: 'tags', destination: 'Tag', inverse: 'item', isToMany: true, isOrdered: true, isOptional: true, deleteRule: 'Cascade', minCount: 0, maxCount: 0 },
        ],
      },
      { name: 'Tag', parent: 'Item', isAbstract: true, constraints: [], properties: [expect.objectContaining({ name: 'item', isToMany: false, maxCount: 1 })] },
    ],
  })
})

test('says why a data model can’t be read', () => {
  const path = join(folder, 'Model.xcdatamodeld')
  mkdirSync(path)
  expect(() => readDataModel(path)).toThrow('Model.xcdatamodeld has no model in it')
  mkdirSync(join(path, 'A.xcdatamodel'))
  expect(() => readDataModel(path)).toThrow('A.xcdatamodel has no contents')
  write('Model.xcdatamodeld/A.xcdatamodel/elements', 'bplist00')
  expect(() => readDataModel(path)).toThrow('A.xcdatamodel is in the format of an old Xcode')
  for (const [text, why] of [['bplist00\u0001', 'A.xcdatamodel/contents'], ['<plist/>', 'is no data model'], [model('<entity/>'), '<entity> has no name']]) {
    write('Model.xcdatamodeld/A.xcdatamodel/contents', text!)
    expect(() => readDataModel(path)).toThrow(why)
  }
})

test('writes the classes that Xcode writes', () => {
  const types = ['Integer 16', 'Integer 32', 'Integer 64', 'Double', 'Float', 'Boolean', 'Date'].flatMap((type, index) => ['YES', 'NO'].map(scalar => `<attribute name="n${index}${scalar[0]}" attributeType="${type}" usesScalarValueType="${scalar}"/>`)).join('')
  const others = ['String', 'Decimal', 'Binary', 'UUID', 'URI', 'Transformable'].map((type, index) => `<attribute name="o${index}" attributeType="${type}"/>`).join('')
  const custom = ['NSArray', '[String]', '.Photo', 'App.Photo', 'CoreLocation.CLLocation', '[String: [Int]]', '.'].map((type, index) => `<attribute name="c${index}" attributeType="Transformable" customClassName="${type}"/>`).join('')
  const text = swift(read(entity('Item', types + others + custom)))
  expect([...text.matchAll(/@NSManaged public var (\w+): (.*)/g)].map(match => match.slice(1).join(' '))).toEqual([
    'n0Y Int16', 'n0N NSNumber?', 'n1Y Int32', 'n1N NSNumber?', 'n2Y Int64', 'n2N NSNumber?', 'n3Y Double', 'n3N NSNumber?', 'n4Y Float', 'n4N NSNumber?', 'n5Y Bool', 'n5N NSNumber?', 'n6Y TimeInterval', 'n6N Date?',
    'o0 String?', 'o1 NSDecimalNumber?', 'o2 Data?', 'o3 UUID?', 'o4 URL?', 'o5 NSObject?',
    'c0 NSArray?', 'c1 [String]?', 'c2 Photo?', 'c3 Photo?', 'c4 CLLocation?', 'c5 [String: [Int]]?', 'c6 NSObject?',
  ])
  expect(text).toContain('import CoreData\nimport CoreLocation\nimport Foundation\nimport UIKit\n')
  expect(text).toContain('nonisolated public class Item: NSManagedObject, @unchecked Sendable {}')
  expect(text).toContain('@nonobjc public class func fetchRequest() -> NSFetchRequest<Item> { NSFetchRequest<Item>(entityName: "Item") }')
  expect(text).toContain('nonisolated extension Item: Identifiable {}')
})

test('writes relationships with their methods', () => {
  const text = swift(read(entity('Item', '<relationship name="tags" toMany="YES" destinationEntity="Tag"/><relationship name="parts" toMany="YES" ordered="YES" destinationEntity="Plain"/><relationship name="owner" maxCount="1" destinationEntity="Tag"/>') + entity('Tag') + entity('Plain', '', '')))
  expect(text).toContain('var tags: NSSet?')
  expect(text).toContain('var parts: NSOrderedSet?')
  expect(text).toContain('var owner: Tag?')
  expect([...text.matchAll(/@objc\((.*)\) @NSManaged public func (.*)/g)].map(match => match.slice(1).join(' '))).toEqual([
    'addTagsObject: addToTags(_ value: Tag)', 'removeTagsObject: removeFromTags(_ value: Tag)', 'addTags: addToTags(_ values: NSSet)', 'removeTags: removeFromTags(_ values: NSSet)',
    'insertObject:inPartsAtIndex: insertIntoParts(_ value: NSManagedObject, at idx: Int)', 'removeObjectFromPartsAtIndex: removeFromParts(at idx: Int)',
    'insertParts:atIndexes: insertIntoParts(_ values: [NSManagedObject], at indexes: NSIndexSet)', 'removePartsAtIndexes: removeFromParts(at indexes: NSIndexSet)',
    'replaceObjectInPartsAtIndex:withObject: replaceParts(at idx: Int, with value: NSManagedObject)', 'replacePartsAtIndexes:withParts: replaceParts(at indexes: NSIndexSet, with values: [NSManagedObject])',
    'addPartsObject: addToParts(_ value: NSManagedObject)', 'removePartsObject: removeFromParts(_ value: NSManagedObject)', 'addParts: addToParts(_ values: NSOrderedSet)', 'removeParts: removeFromParts(_ values: NSOrderedSet)',
  ])
})

test('finds the classes an app wrote itself, by either name', () => {
  const name = '<attribute name="name" attributeType="String"/>', manual = (className: string) => `representedClassName="${className}"`
  const one = read(entity('Item', name, manual('Item')) + entity('Tag', name, manual('.Label')) + entity('Note', name, 'representedClassName="Note" codeGenerationType="category"')
    + entity('Far', name, manual('Kit.Far')) + entity('Secret', name, manual('Secret')) + entity('Mac', name, manual('Mac')) + entity('Sub', '<attribute name="more" attributeType="String"/>', 'representedClassName="Sub" parentEntity="Item"'))
  const text = swift(one, {
    'Item.swift': 'public class Item: NSManagedObject { @NSManaged public var name: String?\n @NSManaged private var hidden: Int\n var plain = 1 }\nclass Sub: Item {}\nextension Sub { @NSManaged @objc(more) var extra: String? }',
    'Tag.swift': 'enum Things { @objc(Label) final class Tag: NSManagedObject, Identifiable { @NSManaged private(set) var name: String? } }',
    'Note.swift': 'class Note: NSManagedObject { @nonobjc public class func fetchRequest() -> NSFetchRequest<Note> { .init() } }\nextension Note: Identifiable {}\nprivate class Secret: NSManagedObject {}\n#if os(macOS)\nclass Mac: NSManagedObject {}\n#endif\n// class Far: NSManagedObject {}',
  }, { others: new Set(['Kit']) })
  const classes = [...text.matchAll(/_generated\("(\w+)", className: "([^"]*)", class: (\S+), /g)].map(match => match.slice(1).join(' '))
  expect(classes).toEqual(['Item Item Item.self', 'Tag .Label Things.Tag.self', 'Note Note Note.self', 'Far Kit.Far nil', 'Secret Secret nil', 'Mac Mac nil', 'Sub Sub Sub.self'])
  // The paths of a class above count for each one below as well.
  expect([...text.matchAll(/^ +(\\.*),$/gm)].map(match => match[1])).toEqual(['\\Item.name: "name"', '\\Things.Tag.name: "name"', '\\Note.name: "name"', '\\Sub.name: "name"', '\\Sub.extra: "more"'])
  expect([...text.matchAll(/^nonisolated extension (.*) \{/gm)].map(match => match[1])).toEqual(['Note'])
  expect(text).not.toContain('Identifiable')
  expect(text).not.toContain('fetchRequest')
})

test('writes a class that the app only extends', () => {
  const one = read(entity('Item', '<attribute name="title" attributeType="String"/><attribute name="size" attributeType="Double"/><relationship name="tags" toMany="YES" destinationEntity="Tag"/>') + entity('Tag', '', 'representedClassName="Tag" codeGenerationType="class" parentEntity="Item"'))
  const text = swift(one, {
    'Item+Shown.swift': 'extension Item { var shown: String { title ?? "" } }',
    'Item+More.swift': 'import Foundation\nextension Item: Identifiable { public var id: String { shown }\n class func fetchRequest(of title: String) {} }\nextension Tag { static let all = 1 }',
    'Shape.swift': 'struct Shape { class Tag {} }',
  })
  expect(text).toContain('public class Item: NSManagedObject, @unchecked Sendable {}')
  expect([...text.matchAll(/@NSManaged public var (\w+)/g)].map(match => match[1])).toEqual(['title', 'size', 'tags'])
  expect(text).toContain('className: ".Item", class: Item.self')
  expect(text).toContain('\\Item.title: "title"')
  // The app says it itself, for the class below as well.
  expect(text).not.toContain('Identifiable')
})

test('leaves out only what an extension already has', () => {
  const one = read(entity('Item', '<attribute name="size" attributeType="Double"/><attribute name="title" attributeType="String"/><relationship name="history" toMany="YES" destinationEntity="Item"/>'))
  const made = (code: string) => {
    const text = swift(one, { 'Item+More.swift': `extension Item {\n${code}\n}` })
    return [...text.matchAll(/public (?:var|class func) (\w+)|^ +\\Item\.(\w+):/gm)].map(match => match[1] ?? `.${match[2]}`).join(' ')
  }
  const all = 'fetchRequest size title history .size .title .history'
  // Another function or one of the type itself can have the name as well.
  expect(made('func history(for day: Int) -> [Item] { [] }\n static let size = 3\n public static private(set) var title = ""')).toBe(all)
  expect(made('class func fetchRequest(of title: String) -> NSFetchRequest<Item> { let r = fetchRequest(); return r }\n static func fetchRequest<T>(_ type: T.Type) {}\n func fetchRequest() {}')).toBe(all)
  expect(made('class @MainActor func size() {}\n var shown: Int { let title = 1; return title }\n func title(_ short: Bool = true) {}')).toBe(all)
  // These can't stand beside it.
  expect(made('static let more = 1\n var size: Int { 3 }\n func history() -> [Item] { [] }')).toBe('fetchRequest title .title')
  expect(made('@nonobjc public class func fetchRequest() -> NSFetchRequest<Item> { .init() }\n func `title`<T>( ) -> T? { nil }')).toBe('size history .size .history')
})

test('writes entities below others, names Swift keeps for itself, and texts', () => {
  const text = swift(read(entity('Child', '<attribute name="in" attributeType="String" defaultValueString="a\\b &quot;c&quot;"/>', 'representedClassName="Child" codeGenerationType="class" parentEntity="Base"')
    + entity('Base', '<attribute name="id" attributeType="UUID"/><uniquenessConstraints><uniquenessConstraint><constraint value="id"/></uniquenessConstraint></uniquenessConstraints>', 'representedClassName="Base" codeGenerationType="class" isAbstract="YES"'), 'My Model-1'))
  expect(text).toContain('nonisolated public class Child: Base, @unchecked Sendable {}')
  expect(text).toContain('@NSManaged public var `in`: String?')
  expect(text).toContain('\\Child.id: "id"')
  expect(text).toContain('\\Child.`in`: "in"')
  expect(text).toContain('defaultValue: "a\\\\b \\"c\\""')
  expect([...text.matchAll(/: Identifiable/g)].length).toBe(1)
  expect(text).toContain('isAbstract: true, properties: properties, keyPaths: keyPaths, uniqueness: [["id"]])')
  expect(text).toContain('public enum _SwiftUIWebCoreDataModel_My_Model_1: _GeneratedCoreDataModel')
})

test('writes defaults as values of their type', () => {
  const given = (type: string, value: string) => /defaultValue: (.*?)\),$/m.exec(swift(read(entity('A', `<attribute name="a" attributeType="${type}" ${type === 'Date' ? 'defaultDateTimeInterval' : 'defaultValueString'}="${value}"/>`))))?.[1]
  expect([['Integer 16', '3'], ['Integer 64', '0.0'], ['Integer 32', 'x'], ['Double', '1.50'], ['Float', '-2'], ['Boolean', 'YES'], ['Boolean', 'NO'], ['Date', '60'], ['Decimal', '0.10'], ['String', ''], ['URI', 'https://example.com'], ['UUID', 'x'], ['Binary', 'x']]
    .map(([type, value]) => given(type!, value!))).toEqual(['Int64(3)', 'Int64(0)', undefined, 'Double(1.5)', 'Double(-2)', 'true', 'false', 'Date(timeIntervalSinceReferenceDate: 60)', '"0.10"', '""', 'URL(string: "https://example.com")', 'UUID(uuidString: "x")', undefined])
})

test('describes earlier versions only for code that asks for them, and marks where each one would be', () => {
  for (const name of ['Model', 'Model 2']) write(`Model.xcdatamodeld/${name}.xcdatamodel/contents`, model(entity('Item')))
  write('Old.xcdatamodel/contents', model(entity('Old')))
  const models = [readDataModel(join(folder, 'Old.xcdatamodel')), readDataModel(join(folder, 'Model.xcdatamodeld'))]
  const { files, markers } = dataModelCode(models, 'Kit', new Map())
  expect([...markers]).toEqual([['Model.momd/Model.mom', 'Kit'], ['Model.momd/Model 2.mom', 'Kit'], ['Old.mom', 'Kit']])
  expect([...files.keys()]).toEqual(['MobileOnWeb/CoreData/Model.swift', 'MobileOnWeb/CoreData/Old.swift', 'MobileOnWeb/CoreData/All models.swift'])
  expect(files.get('MobileOnWeb/CoreData/All models.swift')).toContain('{ [_SwiftUIWebCoreDataModel_Model.self, _SwiftUIWebCoreDataModel_Old.self] }')
  expect(files.get('MobileOnWeb/CoreData/Model.swift')).not.toContain('_generatedVersion')
  const asked = dataModelCode([...models].reverse(), 'Kit', new Map([['A.swift', 'let a = NSMigrationManager(sourceModel: b, destinationModel: c)']])).files
  expect(asked.get('MobileOnWeb/CoreData/Model.swift')).toContain('enum _SwiftUIWebCoreDataModel_Model__Model: _GeneratedCoreDataModel')
  expect(asked.get('MobileOnWeb/CoreData/All models.swift')).toContain('{ [_SwiftUIWebCoreDataModel_Model__Model.self] }')
  // Whatever the order of the folders, the same text comes out.
  expect(dataModelCode([...models].reverse(), 'Kit', new Map())).toEqual({ files, markers })
})
