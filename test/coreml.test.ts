import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { modelCode, withCoreML, withoutWeights } from '../src/generate/coreml.ts'
import type { Source } from '../src/generate/modules.ts'
import { readMLModel } from '../src/xcode/mlmodel.ts'
import { readAppTargets } from '../src/xcode/project.ts'
import { array, byNumber, byString, double, field, image, int64, model, numbers, packed, state, string, strings } from './mlmodel.ts'

let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-')) })
afterEach(() => rmSync(folder, { recursive: true }))
const write = (path: string, text: string | Uint8Array) => { mkdirSync(dirname(join(folder, path)), { recursive: true }); writeFileSync(join(folder, path), text); return join(folder, path) }

const classifier = () => model({
  inputs: [[image(224, 112), 'image', 'A picture']], outputs: [[byString, 'classLabelProbs'], [string, 'classLabel']], predicted: 'classLabel', probabilities: 'classLabelProbs',
  about: [field(1, 'Finds fruit'), field(3, 'Someone'), field(100, [field(1, 'colour'), field(2, 'red')])], more: [field(403, [field(100, [field(1, 'apple'), field(1, 'pear')])])],
})
const simple = (version = 4) => model({ version, inputs: [[double, 'area']], outputs: [[double, 'price']] })
const app = (files: Record<string, string>, models: Record<string, string>, more: Partial<Source> = {}): Source => (
  { name: 'App', isApp: true, files: new Map(Object.entries(files)), models: new Map(Object.entries(models)), imports: [], uses: [], resources: [], settings: [], ...more })

test('reads what a model says about itself', () => {
  expect(readMLModel(write('Fruit.mlmodel', classifier()))).toEqual({
    name: 'Fruit', version: 4, inputs: [{ name: 'image', type: 'image', shape: [224, 112], text: 'A picture' }], outputs: [{ name: 'classLabelProbs', type: 'dictionary', of: 'string' }, { name: 'classLabel', type: 'string' }],
    predicted: 'classLabel', probabilities: 'classLabelProbs', labels: ['apple', 'pear'], metadata: { description: 'Finds fruit', author: 'Someone' }, own: { colour: 'red' },
  })
  const range = (least: number, most: number) => field(1, [field(1, least), field(2, most)])
  const flexible = readMLModel(write('Flexible.mlmodel', model({
    version: 9, outputs: [[byNumber, 'marks']], states: [[state([1, 8]), 'cache']], training: [[int64, 'label']],
    inputs: [
      [array([], 65568, field(21, [field(1, [packed(1, [1, 64])]), field(1, [packed(1, [1, 128])])])), 'either'], [array([], 131104, field(31, [range(1, 1), range(2, -1)])), 'long', '', true],
      [image(32, 32, 10, field(31, [field(1, [field(1, 16), field(2, 64)]), field(2, [field(1, 8), field(2, -1)])])), 'grey'], [image(32, 32, 40, field(21, [field(1, [field(1, 32), field(2, 32)])])), 'half'], [numbers, 'ids'], [strings, 'words'],
    ],
    more: [field(10, 1), field(200, [field(1, [field(1, [field(1, 4)]), field(1, [field(400, [field(101, [packed(1, [3, 300, -1])])])])])])],
  })))
  expect(flexible).toMatchObject({
    states: [{ name: 'cache', type: 'state', shape: [1, 8], data: 65552 }], training: [{ name: 'label', type: 'int64' }], updatable: true, numbers: [3, 300, -1],
    inputs: [
      { shape: [1, 64], shapes: [[1, 64], [1, 128]], data: 65568 }, { shape: [1, 2], ranges: [[1, 1], [2, -1]], optional: true },
      { gray: 8, ranges: [[16, 64], [8, -1]] }, { gray: 16, shapes: [[32, 32]] }, { of: 'int64', ranges: [[2, 5]] }, { of: 'string', ranges: [[0, -1]] },
    ],
  })
  // One with several functions has its inputs in them.
  const inside = (name: string, input: string) => field(20, [field(1, name), field(2, [field(1, input), field(3, [double])]), field(3, [field(1, 'out'), field(3, [double])])])
  const functions = Buffer.concat([field(1, 9), field(2, [inside('small', 'a'), inside('big', 'b'), field(21, 'big')])])
  expect(readMLModel(write('Functions.mlmodel', functions))).toMatchObject({ inputs: [{ name: 'b' }], outputs: [{ name: 'out' }] })
  // One with very many labels takes no longer than its size.
  const many = model({ inputs: [], outputs: [], more: [field(403, [field(100, Array.from({ length: 100_000 }, (_, index) => field(1, `label ${index}`)))])] })
  expect(readMLModel(write('Many.mlmodel', many)).labels).toHaveLength(100_000)
  // Nor does a damaged one, with a number that never ends.
  const endless = model({ inputs: [], outputs: [], more: [field(403, [field(101, [field(1, [Buffer.alloc(400_000, 255)])])])] }), from = Date.now()
  expect(() => readMLModel(write('Endless.mlmodel', endless))).toThrow('it isn’t a Core ML model, or it is damaged')
  expect(Date.now() - from).toBeLessThan(2000)
})

test('reads the model in a package of files', () => {
  const manifest = (path: string) => JSON.stringify({ rootModelIdentifier: 'B', itemInfoEntries: { A: { path: 'com.apple.CoreML/weights' }, B: { path } } }), path = join(folder, 'House.mlpackage')
  write('House.mlpackage/Data/com.apple.CoreML/model.mlmodel', simple(7))
  expect(() => readMLModel(path)).toThrow('it has no Manifest.json')
  write('House.mlpackage/Manifest.json', manifest('com.apple.CoreML/model.mlmodel'))
  expect(readMLModel(path)).toMatchObject({ name: 'House', version: 7, inputs: [{ name: 'area' }] })
  for (const [text, why] of [['{}', 'names no model'], ['no json', 'names no model'], [manifest('gone.mlmodel'), 'the file isn’t there'], [manifest('../../Other.mlmodel'), 'names a file outside of it']]) {
    write('House.mlpackage/Manifest.json', text!)
    expect(() => readMLModel(path)).toThrow(why)
  }
})

test('says why a model can’t be read', () => {
  for (const [bytes, why] of [['', 'it isn’t a Core ML model'], ['some text', 'it isn’t a Core ML model'], [classifier().subarray(0, 60), 'it isn’t a Core ML model'], ['version https://git-lfs.github.com/spec/v1\n', 'only a note from Git LFS is there'],
    [model({ inputs: [[field(99, []), 'odd']], outputs: [] }), '“odd” has a type that isn’t known']] as const) expect(() => readMLModel(write('A.mlmodel', bytes as string))).toThrow(why)
  const module = app({}, { 'App/A.mlmodel': write('A.mlmodel', 'x'), 'App/Gone.mlmodel': join(folder, 'Gone.mlmodel') })
  withCoreML(module)
  expect(module.lost).toEqual(['The model `App/A.mlmodel` is missing: it isn’t a Core ML model, or it is damaged.', 'The model `App/Gone.mlmodel` is missing: the file isn’t there.'])
  expect([...module.files, ...module.compiledModels ?? []]).toEqual([])
})

test('writes the classes Xcode does', () => {
  const code = modelCode(readMLModel(write('Fruit Finder-2.mlmodel', classifier())))
  for (const line of [
    '@available(iOS 13.0, *)', 'class Fruit_Finder_2Input: MLFeatureProvider', 'var image: CVPixelBuffer', 'init(image: CVPixelBuffer) {', 'convenience init(imageWith image: CGImage) throws', 'convenience init(imageAt image: URL) throws',
    'pixelsWide: 224, pixelsHigh: 112, pixelFormatType: kCVPixelFormatType_32ARGB', 'func setImage(with image: CGImage) throws', 'func setImage(with image: URL) throws',
    'class Fruit_Finder_2Output: MLFeatureProvider', 'var classLabelProbs: [String : Double]', 'var classLabel: String', 'init(features: any MLFeatureProvider)', 'url(forResource: "Fruit Finder-2", withExtension: "mlmodelc")',
    'convenience init(configuration: MLModelConfiguration) throws', 'class func load(configuration: MLModelConfiguration = MLModelConfiguration()) async throws -> Fruit_Finder_2',
    'func prediction(input: Fruit_Finder_2Input) throws -> Fruit_Finder_2Output', 'func prediction(image: CVPixelBuffer) throws -> Fruit_Finder_2Output', 'func predictions(inputs: [Fruit_Finder_2Input]',
  ]) expect(code).toContain(line)
  expect(code).not.toMatch(/ShapedArray|makeState|TrainingInput|Bundle\.module/)

  const all = modelCode(readMLModel(write('2nd.mlmodel', model({
    version: 9, inputs: [[array([1, 3], 65568), 'input.1'], [array([2], 131104), 'in', '', true], [numbers, 'ids'], [byNumber, 'marks']], outputs: [[array([1, 2], 65600), '853'], [int64, 'provider']], states: [[state([1]), 'cache']], training: [[double, 'x']],
  }))), { isPackage: true, sendable: type => type !== '_2nd' })
  for (const line of [
    'class _2ndInput', 'class _2ndTrainingInput', 'var input_1: MLMultiArray', 'if featureName == "input.1" {', 'var input_1ShapedArray: MLShapedArray<Float>', '`in`: MLMultiArray? = nil', 'var ids: [Int64]', 'var marks: [Int64 : Double]',
    '    @_disfavoredOverload\n    convenience init(input_1: MLShapedArray<Float>, `in`: MLShapedArray<Int32>? = nil', 'var _853: MLMultiArray { provider.featureValue(for: "853")', 'var provider_: Int64', 'func makeState() -> MLState',
    'func prediction(input: _2ndInput, using state: MLState) throws', 'Bundle.module.url', 'nonisolated class _2nd {',
  ]) expect(all).toContain(line)
})

test('gives an app its classes and the site a small file for each model', () => {
  const module = app({ 'App/Old.swift': 'class Old {}\n', 'App/A.swift': 'extension House: @unchecked Sendable {}\n' }, { 'App/House.mlmodel': write('House.mlmodel', simple()), 'App/Old.mlmodel': write('Old.mlmodel', simple()), 'More/House.mlmodel': write('More/House.mlmodel', simple()), 'App/Done.mlmodelc': join(folder, 'Done.mlmodelc') })
  withCoreML(module)
  expect([...module.files.keys()]).toEqual(['App/Old.swift', 'App/A.swift', 'MobileOnWeb/CoreML/House.swift'])
  expect(module.files.get('MobileOnWeb/CoreML/House.swift')).toContain('nonisolated class House {')
  expect(module.imports).toEqual(['CoreML', 'Foundation'])
  expect([...module.compiledModels!.keys()]).toEqual(['House.mlmodelc/model.json', 'Old.mlmodelc/model.json'])
  expect(JSON.parse(module.compiledModels!.get('House.mlmodelc/model.json')!)).toMatchObject({ outputs: [{ name: 'price', type: 'double' }] })
  expect(module.lost!.map(line => /`(.*)` (doesn’t run|is missing: .*)/.exec(line)!.slice(1))).toEqual([['App/House.mlmodel', 'doesn’t run'], ['App/Old.mlmodel', 'doesn’t run'], ['More/House.mlmodel', 'is missing: there is another one with that name.'], ['App/Done.mlmodelc', 'doesn’t run']])

  const without = app({}, { 'House.mlmodel': join(folder, 'House.mlmodel') })
  withCoreML(without, 'None')
  expect([without.files.size, without.compiledModels!.size, without.lost!.length]).toEqual([0, 1, 1])

  const kit = app({}, { 'Kit/House.mlmodel': join(folder, 'House.mlmodel') }, { name: 'Kit', isApp: undefined })
  withCoreML(kit)
  expect(kit.resources).toEqual(['.copy("MobileOnWeb/CoreML/House.mlmodelc")'])
  expect([...kit.files.keys()]).toEqual(['MobileOnWeb/CoreML/House.swift', 'MobileOnWeb/CoreML/House.mlmodelc/model.json'])
})

test('brings Vision’s part for Core ML when an app uses it, and Core ML with Vision', () => {
  const after = (code: string, imports: string[]) => { const module = app({ 'A.swift': code }, {}, { imports }); withCoreML(module); return module.imports }
  expect(after('let request = VNCoreMLRequest(model: model)', ['Vision'])).toEqual(['Vision', '_Vision_CoreML'])
  expect(after('let value: MLMultiArray', ['Vision'])).toEqual(['CoreML', 'Vision'])
  expect(after('let request = VNRecognizeTextRequest() // VNCoreMLRequest', ['Vision'])).toEqual(['Vision'])
  expect(after('struct MLModel {}', ['SwiftUI'])).toEqual(['SwiftUI'])
})

test('changes classes of an earlier Xcode so that they work without the Objective-C runtime', () => {
  const module = app({ 'Old.swift': 'try! self.init(contentsOf: type(of:self).urlOfModelInThisBundle)\nMLFeatureValue(dictionary: probs as [AnyHashable : NSNumber])\n' }, {}, { imports: ['CoreML'] })
  withCoreML(module)
  expect(module.files.get('Old.swift')).toBe('self.init(model: MLModel(_inDemo: type(of:self).urlOfModelInThisBundle))\nMLFeatureValue(dictionary: probs)\n')
})

test('leaves the weights of compiled models out of a site', () => {
  for (const path of ['A.mlmodelc/metadata.json', 'A.mlmodelc/weights/weight.bin', 'Sub/B.mlmodelc/model.mil', 'C.mlmodelc/model.json', 'D.mlpackage/Manifest.json', 'D.mlpackage/Data/com.apple.CoreML/model.mlmodel', 'weights/other.bin']) write(path, 'x')
  withoutWeights(folder)
  expect(readdirSync(folder, { recursive: true, withFileTypes: true }).filter(one => one.isFile()).map(one => join(one.parentPath, one.name).slice(folder.length + 1)).sort())
    .toEqual(['A.mlmodelc/metadata.json', 'C.mlmodelc/model.json', 'D.mlpackage/Manifest.json', 'Sub/B.mlmodelc/metadata.json', 'weights/other.bin'])
})

test('takes a package of model files in a project as one thing', () => {
  for (const path of ['App/A.swift', 'App/House.mlpackage/Manifest.json', 'App/House.mlpackage/Data/model.mlmodel', 'App/Fruit.mlmodel', 'App/Done.mlmodelc/model.mil']) write(path, '')
  write('App.xcodeproj/project.pbxproj', `{ rootObject = P; objects = {
    P = {isa = PBXProject; mainGroup = G; targets = (T); }; G = {isa = PBXGroup; children = (F); sourceTree = "<group>"; }; F = {isa = PBXFileSystemSynchronizedRootGroup; path = App; sourceTree = "<group>"; };
    T = {isa = PBXNativeTarget; name = App; productType = "com.apple.product-type.application"; buildPhases = (); fileSystemSynchronizedGroups = (F); }; }; }`)
  expect(readAppTargets(join(folder, 'App.xcodeproj'))[0]!.resources.sort()).toEqual(['App/Done.mlmodelc', 'App/Fruit.mlmodel', 'App/House.mlpackage'])
})
