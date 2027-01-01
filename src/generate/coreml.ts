import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import { blank } from '../swift.ts'
import { type Feature, type MLModelFile, readMLModel } from '../xcode/mlmodel.ts'
import { identifier, literal } from './coredata.ts'
import type { Source } from './modules.ts'

/** The iPhone system each version of the format came with. */
const systems: Record<number, string> = { 1: '11.0', 2: '11.2', 3: '12.0', 4: '13.0', 5: '14.0', 6: '15.0', 7: '16.0', 8: '17.0', 9: '18.0' }
const scalars: Record<number, string> = { 65552: 'Float16', 65568: 'Float', 65600: 'Double', 131104: 'Int32', 131080: 'Int8' }

/** A name as Swift can have it: `input.1` is `input_1`. */
const plain = (name: string) => name.replace(/[^\p{L}\p{N}_]/gu, '_').replace(/^(?=\p{N}|$)/u, '_')

/** A feature with what its type is in Swift, how that becomes a feature value and how it is read from one. */
interface Property extends Feature { swift: string, value: (name: string) => string, read: string }

function propertiesOf(features: Feature[], taken: string[]): Property[] {
  const names = new Set(taken)
  return features.map(feature => {
    let name = plain(feature.name)
    while (names.has(name)) name += '_'
    names.add(name)
    const isNumber = feature.of === 'int64'
    const [swift, value, read]: [string, (name: string) => string, string] = {
      int64: ['Int64', (name: string) => `MLFeatureValue(int64: ${name})`, '.int64Value'],
      double: ['Double', (name: string) => `MLFeatureValue(double: ${name})`, '.doubleValue'],
      string: ['String', (name: string) => `MLFeatureValue(string: ${name})`, '.stringValue'],
      image: ['CVPixelBuffer', (name: string) => `MLFeatureValue(pixelBuffer: ${name})`, '.imageBufferValue!'],
      multiArray: ['MLMultiArray', (name: string) => `MLFeatureValue(multiArray: ${name})`, '.multiArrayValue!'],
      dictionary: [isNumber ? '[Int64 : Double]' : '[String : Double]', (name: string) => `try! MLFeatureValue(dictionary: ${name})`, isNumber ? '._byInteger' : '._byString'],
      sequence: isNumber ? ['[Int64]', (name: string) => `MLFeatureValue(sequence: MLSequence(int64s: ${name}.map { NSNumber(value: $0) }))`, '.sequenceValue!.int64Values.map { $0.int64Value }']
        : ['[String]', (name: string) => `MLFeatureValue(sequence: MLSequence(strings: ${name}))`, '.sequenceValue!.stringValues'],
      state: ['MLMultiArray', (name: string) => `MLFeatureValue(multiArray: ${name})`, '.multiArrayValue!'],
    }[feature.type] as any
    return { ...feature, text: feature.name, name, swift, value, read }
  })
}

const typeOf = (one: Property) => one.swift + (one.optional ? '?' : '')
const parameter = (one: Property, type = typeOf(one)) => `${identifier(one.name)}: ${type}${one.optional ? ' = nil' : ''}`
const shaped = (one: Property) => (one.type === 'multiArray' && scalars[one.data!] ? `MLShapedArray<${scalars[one.data!]}>` : undefined)
const list = (items: string[]) => items.join(', ')
const pass = (inputs: Property[], change = (one: Property) => identifier(one.name)) => list(inputs.map(one => `${identifier(one.name)}: ${change(one)}`))
/** An array for those who gave a shaped one. */
const unshaped = (one: Property) => (shaped(one) ? one.optional ? `${identifier(one.name)}.map { MLMultiArray($0) }` : `MLMultiArray(${identifier(one.name)})` : identifier(one.name))
/** Where an array can be left out, a call without it means the first of the two functions. */
const second = (inputs: Property[]) => (inputs.some(one => one.optional && shaped(one)) ? '    @_disfavoredOverload\n' : '')

function inputClass(name: string, inputs: Property[], start: string, end: string): string {
  const pictures = inputs.filter(one => one.type === 'image'), arrays = inputs.filter(shaped)
  const pixels = (one: Property, from: string) => `try MLFeatureValue(${from}: ${identifier(one.name)}, pixelsWide: ${one.shape![0]}, pixelsHigh: ${one.shape![1]}, `
    + `pixelFormatType: ${one.gray === 16 ? 'kCVPixelFormatType_OneComponent16Half' : one.gray ? 'kCVPixelFormatType_OneComponent8' : 'kCVPixelFormatType_32ARGB'}, options: nil).imageBufferValue!`
  let text = `${start}class ${name}: MLFeatureProvider${end} {\n`
  for (const one of inputs) text += `    var ${identifier(one.name)}: ${typeOf(one)}\n`
  text += `    var featureNames: Set<String> { [${list(inputs.map(one => literal(one.text!)))}] }\n    func featureValue(for featureName: String) -> MLFeatureValue? {\n`
  for (const one of inputs) text += `        if featureName == ${literal(one.text!)} { return ${one.optional ? `${identifier(one.name)}.map { ${one.value('$0')} }` : one.value(identifier(one.name))} }\n`
  text += `        return nil\n    }\n    init(${list(inputs.map(one => parameter(one)))}) {\n${inputs.map(one => `        self.${identifier(one.name)} = ${identifier(one.name)}\n`).join('')}    }\n`
  if (arrays.length) text += `${second(inputs)}    convenience init(${list(inputs.map(one => parameter(one, shaped(one) && shaped(one)! + (one.optional ? '?' : ''))))}) { self.init(${pass(inputs, unshaped)}) }\n`
  if (pictures.length) for (const [suffix, type, from] of [['With', 'CGImage', 'cgImage'], ['At', 'URL', 'imageAt']] as const) {
    text += `    convenience init(${list(inputs.map(one => (one.type === 'image' ? `${plain(one.name)}${suffix} ${identifier(one.name)}: ${type}` : parameter(one))))}) throws { self.init(${pass(inputs, one => (one.type === 'image' ? pixels(one, from) : identifier(one.name)))}) }\n`
  }
  for (const one of pictures) for (const [type, from] of [['CGImage', 'cgImage'], ['URL', 'imageAt']] as const) {
    text += `    func set${one.name[0]!.toUpperCase()}${one.name.slice(1)}(with ${identifier(one.name)}: ${type}) throws { self.${identifier(one.name)} = ${pixels(one, from)} }\n`
  }
  return `${text}${arrays.map(twin).join('')}}\n`
}

/** The same array as a shaped one. */
const twin = (one: Property) => `    var ${plain(one.name)}ShapedArray: ${shaped(one)}${one.optional ? '?' : ''} {
        get { ${one.optional ? `${identifier(one.name)}.map { ${shaped(one)}(converting: $0) }` : `${shaped(one)}(converting: ${identifier(one.name)})`} }
        set { ${identifier(one.name)} = ${one.optional ? 'newValue.map { MLMultiArray($0) }' : 'MLMultiArray(newValue)'} }
    }
`

function outputClass(name: string, outputs: Property[], start: string, end: string): string {
  let text = `${start}class ${name}: MLFeatureProvider${end} {\n    private let provider: any MLFeatureProvider\n`
  for (const one of outputs) {
    text += `    var ${identifier(one.name)}: ${one.swift} { provider.featureValue(for: ${literal(one.text!)})!${one.read} }\n`
    if (shaped(one)) text += `    var ${plain(one.name)}ShapedArray: ${shaped(one)} { ${shaped(one)}(converting: ${identifier(one.name)}) }\n`
  }
  return `${text}    var featureNames: Set<String> { provider.featureNames }
    func featureValue(for featureName: String) -> MLFeatureValue? { provider.featureValue(for: featureName) }
${outputs.length ? `    init(${list(outputs.map(one => `${identifier(one.name)}: ${one.swift}`))}) {
        provider = try! MLDictionaryFeatureProvider(dictionary: [${list(outputs.map(one => `${literal(one.text!)}: ${one.value(identifier(one.name))}`))}])
    }
` : ''}    init(features: any MLFeatureProvider) { provider = features }
}
`
}

/**
 * The classes Xcode writes for a model. It also has an `async` twin of `prediction(input:options:)`, which is left out:
 * code that waits for a function that isn't `async` is fine, while code for older iPhones doesn't wait.
 */
export function modelCode(model: MLModelFile, { isPackage = false, sendable = (_: string): boolean => true } = {}): string {
  const name = plain(model.name), start = `@available(iOS ${systems[model.version] ?? '26.0'}, *)\nnonisolated `
  // An app can say so itself, and Swift refuses to hear it twice.
  const end = (type: string, before: string) => (sendable(type) ? `${before} @unchecked Sendable` : '')
  const inputs = propertiesOf(model.inputs, ['featureNames', 'self']), outputs = propertiesOf(model.outputs, ['featureNames', 'provider', 'self'])
  const input = `${name}Input`, output = `${name}Output`
  const parts = [inputClass(input, inputs, start, end(input, ','))]
  if (model.training?.length) parts.push(inputClass(`${name}TrainingInput`, propertiesOf(model.training, ['featureNames', 'self']), start, end(`${name}TrainingInput`, ',')))
  parts.push(outputClass(output, outputs, start, end(output, ',')))
  const load = 'configuration: MLModelConfiguration = MLModelConfiguration()', done = `completionHandler handler: @escaping (Swift.Result<${name}, any Swift.Error>) -> Void`
  parts.push(`${start}class ${name}${end(name, ':')} {
    let model: MLModel
    class var urlOfModelInThisBundle: URL { ${isPackage ? 'Bundle.module' : 'Bundle(for: self)'}.url(forResource: ${literal(model.name)}, withExtension: "mlmodelc")! }

    init(model: MLModel) { self.model = model }
    @available(*, deprecated, message: "Use init(configuration:) instead and handle errors appropriately.")
    convenience init() { self.init(model: MLModel(_inDemo: type(of: self).urlOfModelInThisBundle)) }
    convenience init(configuration: MLModelConfiguration) throws { try self.init(contentsOf: type(of: self).urlOfModelInThisBundle, configuration: configuration) }
    convenience init(contentsOf modelURL: URL) throws { try self.init(model: MLModel(contentsOf: modelURL)) }
    convenience init(contentsOf modelURL: URL, configuration: MLModelConfiguration) throws { try self.init(model: MLModel(contentsOf: modelURL, configuration: configuration)) }
    class func load(${load}, ${done}) { load(contentsOf: urlOfModelInThisBundle, configuration: configuration, completionHandler: handler) }
    class func load(${load}) async throws -> ${name} { try await load(contentsOf: urlOfModelInThisBundle, configuration: configuration) }
    class func load(contentsOf modelURL: URL, ${load}, ${done}) {
        MLModel.load(contentsOf: modelURL, configuration: configuration) { result in handler(result.map { ${name}(model: $0) }) }
    }
    class func load(contentsOf modelURL: URL, ${load}) async throws -> ${name} { ${name}(model: try await MLModel.load(contentsOf: modelURL, configuration: configuration)) }

    func prediction(input: ${input}) throws -> ${output} { try prediction(input: input, options: MLPredictionOptions()) }
    func prediction(input: ${input}, options: MLPredictionOptions) throws -> ${output} { ${output}(features: try model.prediction(from: input, options: options)) }
${model.states?.length ? `    func makeState() -> MLState { model.makeState() }
    func prediction(input: ${input}, using state: MLState) throws -> ${output} { try prediction(input: input, using: state, options: MLPredictionOptions()) }
    func prediction(input: ${input}, using state: MLState, options: MLPredictionOptions) throws -> ${output} { ${output}(features: try model.prediction(from: input, using: state, options: options)) }
` : ''}    func prediction(${list(inputs.map(one => parameter(one)))}) throws -> ${output} { try prediction(input: ${input}(${pass(inputs)})) }
${inputs.some(shaped) ? `${second(inputs)}    func prediction(${list(inputs.map(one => parameter(one, shaped(one) && shaped(one)! + (one.optional ? '?' : ''))))}) throws -> ${output} { try prediction(input: ${input}(${pass(inputs)})) }\n` : ''}    func predictions(inputs: [${input}], options: MLPredictionOptions = MLPredictionOptions()) throws -> [${output}] {
        let results = try model.predictions(from: MLArrayBatchProvider(array: inputs), options: options)
        return (0..<results.count).map { ${output}(features: results.features(at: $0)) }
    }
}
`)
  return `import CoreML\n\n${parts.join('\n')}`
}

/** Vision's part that runs Core ML models. The browser's Vision hasn't got it, so it is a module of its own. */
const visionPart = '_Vision_CoreML'
const usesVisionPart = /\bVN(?:CoreML\w*|ClassificationObservation|RecognizedObjectObservation|PixelBufferObservation|ImageCropAndScaleOption)\b/

/** Adds the classes Xcode writes for a module's Core ML models, and what the site has in the place of the models. */
export function withCoreML(module: Source, language = 'Automatic'): void {
  if (module.kind === 'c' || module.kind === 'macro' || module.platform === 'computer') return
  const code = new Map([...module.files].flatMap(([file, text]) => (file.endsWith('.swift') && typeof text === 'string' ? [[file, blank(text)] as const] : [])))
  const uses = (pattern: RegExp) => [...code.values()].some(text => pattern.test(text))
  const add = (name: string) => { module.imports = [...new Set([...module.imports, name])].sort() }
  const bring = (name: string) => { module.files.set(`MobileOnWeb/${name}.swift`, `@_exported import ${name}\n`); add(name) }
  // On an iPhone, Vision brings Core ML with it.
  if (module.imports.includes('Vision') || module.imports.includes('CoreML')) {
    if (usesVisionPart.test([...code.values()].join('\n'))) bring(visionPart)
    if (!module.imports.includes('CoreML') && uses(/\bML[A-Z]\w+/)) bring('CoreML')
  }

  const lost: string[] = [], names = new Set<string>(), written = new Map<string, string>()
  for (const [place, path] of module.models ?? []) {
    // This one was compiled before it came into the project.
    const isCompiled = extname(path) === '.mlmodelc'
    try {
      if (!isCompiled) {
        const model = readMLModel(path, module.from?.folder), name = plain(model.name)
        if (names.has(name)) throw new Error('there is another one with that name')
        names.add(name)
        written.set(`${model.name}.mlmodelc/model.json`, JSON.stringify(model))
        if (!/^(?:None|Objective-C)$/.test(language) && !uses(new RegExp(`\\bclass\\s+${name}\\b`, 'u'))) {
          const sendable = (type: string) => !uses(new RegExp(`\\bextension\\s+${type}\\s*:[^{]*\\bSendable\\b`, 'u'))
          module.files.set(`MobileOnWeb/CoreML/${name}.swift`, modelCode(model, { isPackage: !module.isApp && !module.isPod, sendable }))
          add('CoreML')
          add('Foundation')
        }
      }
      lost.push(`The model \`${place}\` doesn’t run, because a browser can’t run Core ML models. Loading it fails, as if the file were damaged.`)
    } catch (error) { lost.push(`The model \`${place}\` is missing: ${(error as Error).message}.`) }
  }
  if (lost.length) module.lost = [...module.lost ?? [], ...lost]
  if (module.isApp || module.isPod) { if (written.size) module.compiledModels = new Map([...module.compiledModels ?? [], ...written]) } else {
    // As resources of the package, so that its code still has a `Bundle.module` to look in.
    for (const [file, text] of written) {
      module.files.set(`MobileOnWeb/CoreML/${file}`, text)
      module.resources.push(`.copy(${JSON.stringify(`MobileOnWeb/CoreML/${file.split('/')[0]}`)})`)
    }
  }

  // Some projects have the classes of an earlier Xcode among their own files.
  for (const file of code.keys()) {
    const text = module.files.get(file) as string
    if (!/\burlOfModelInThisBundle\b|MLFeatureValue\(dictionary:/.test(text)) continue
    module.files.set(file, text
      .replace(/try!\s*self\.init\(contentsOf:\s*(type\(of:\s*self\)\.urlOfModelInThisBundle)\)/g, 'self.init(model: MLModel(_inDemo: $1))')
      .replace(/(MLFeatureValue\(dictionary:[^\n]*?)\s+as\s+\[AnyHashable\s*:\s*NSNumber\](?=\s*\))/g, '$1'))
  }
}

/** Takes the parts of compiled models out of a site that nothing there can read. They can be a hundred times bigger than the app. */
export function withoutWeights(folder: string): void {
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    const kind = extname(name), path = join(folder, name)
    if (kind !== '.mlmodelc' && kind !== '.mlpackage' || !existsSync(path)) continue
    const kept = kind === '.mlpackage' ? 'Manifest.json' : existsSync(join(path, 'model.json')) ? 'model.json' : 'metadata.json'
    for (const one of readdirSync(path)) if (basename(one) !== kept) rmSync(join(path, one), { recursive: true })
    // The app can still ask whether the model is there.
    if (!existsSync(join(path, kept))) writeFileSync(join(path, kept), '[]\n')
  }
}
