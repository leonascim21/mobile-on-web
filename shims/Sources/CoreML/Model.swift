// A browser stand-in for Apple's Core ML. A web page can't run Core ML models: loading one throws an
// MLModelError that says so, and the app goes on as it does when a model is missing. Feature values,
// multi arrays, shaped arrays and tensors are plain data and work.
@_exported import CoreGraphics
@_exported import CoreVideo
@_exported import Foundation
@_exported import ImageIO
import Metal

public let MLModelErrorDomain = MLModelError.errorDomain

public struct MLModelError: CustomNSError, LocalizedError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case generic = 0, featureType = 1, io = 3, customLayer, customModel, update, parameters, modelDecryptionKeyFetch, modelDecryption, modelCollection, predictionCancelled

        /// Lets `catch MLModelError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? MLModelError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.CoreML" }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    init(_ code: Code, _ text: String) { self.init(code, userInfo: [NSLocalizedDescriptionKey: text]) }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }
    public var errorDescription: String? { userInfo[NSLocalizedDescriptionKey] as? String }

    public static var generic: Code { .generic }
    public static var featureType: Code { .featureType }
    public static var io: Code { .io }
    public static var customLayer: Code { .customLayer }
    public static var customModel: Code { .customModel }
    public static var update: Code { .update }
    public static var parameters: Code { .parameters }
    public static var modelDecryptionKeyFetch: Code { .modelDecryptionKeyFetch }
    public static var modelDecryption: Code { .modelDecryption }
    public static var modelCollection: Code { .modelCollection }
    public static var predictionCancelled: Code { .predictionCancelled }
}
private func cannot(_ what: String, _ code: MLModelError.Code = .generic) -> MLModelError { MLModelError(code, "\(what), because Core ML models don’t run in a web browser.") }
private func cannotLoad(_ url: URL) -> MLModelError { cannot("The model “\(url.deletingPathExtension().lastPathComponent)” can’t be loaded", .io) }

// MARK: - Settings

public enum MLComputeUnits: Int, Sendable { case cpuOnly = 0, cpuAndGPU, all, cpuAndNeuralEngine }

public struct MLOptimizationHints: Hashable, Sendable {
    public enum ReshapeFrequency: Int, Sendable { case frequent = 0, infrequent }
    public enum SpecializationStrategy: Int, Sendable { case `default` = 0, fastPrediction }
    public var reshapeFrequency = ReshapeFrequency.frequent
    public var specializationStrategy = SpecializationStrategy.default
    public init() {}
}

open class MLModelConfiguration: NSObject, NSCopying {
    open var computeUnits = MLComputeUnits.all
    open var modelDisplayName: String?
    open var functionName: String?
    open var allowLowPrecisionAccumulationOnGPU = false
    open var preferredMetalDevice: (any MTLDevice)?
    open var parameters: [MLParameterKey: Any]?
    open var optimizationHints = MLOptimizationHints()
    public override init() {}
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = MLModelConfiguration()
        copy.computeUnits = computeUnits
        copy.modelDisplayName = modelDisplayName
        copy.functionName = functionName
        copy.allowLowPrecisionAccumulationOnGPU = allowLowPrecisionAccumulationOnGPU
        copy.preferredMetalDevice = preferredMetalDevice
        copy.parameters = parameters
        copy.optimizationHints = optimizationHints
        return copy
    }
}

open class MLPredictionOptions: NSObject {
    open var usesCPUOnly = false
    open var outputBackings: [String: Any] = [:]
    public override init() {}
}

// MARK: - Models

open class MLModel: NSObject {
    public let modelDescription: MLModelDescription
    public let configuration: MLModelConfiguration

    /// A model that can say what it is, but not predict. Classes Xcode writes have an initializer that can't fail, which needs one.
    public init(_inDemo url: URL?) {
        modelDescription = MLModelDescription(url.flatMap(ModelFile.init) ?? ModelFile())
        configuration = MLModelConfiguration()
    }

    public convenience init(contentsOf url: URL) throws { throw cannotLoad(url) }
    public convenience init(contentsOf url: URL, configuration: MLModelConfiguration) throws { throw cannotLoad(url) }
    open class func load(contentsOf url: URL, configuration: MLModelConfiguration = MLModelConfiguration()) async throws -> MLModel { throw cannotLoad(url) }
    open class func load(contentsOf url: URL, configuration: MLModelConfiguration = MLModelConfiguration(), completionHandler handler: @escaping (Result<MLModel, any Error>) -> Void) {
        later(handler) { $0(.failure(cannotLoad(url))) }
    }
    open class func load(asset: MLModelAsset, configuration: MLModelConfiguration) async throws -> MLModel { throw cannot("The model can’t be loaded", .io) }
    @preconcurrency open class func load(_ asset: MLModelAsset, configuration: MLModelConfiguration, completionHandler handler: @escaping @Sendable (MLModel?, (any Error)?) -> Void) {
        later(handler) { $0(nil, cannot("The model can’t be loaded", .io)) }
    }
    open class func compileModel(at modelURL: URL) throws -> URL { throw cannotCompile(modelURL) }
    open class func compileModel(at url: URL, completionHandler handler: @escaping (Result<URL, any Error>) -> Void) { later(handler) { $0(.failure(cannotCompile(url))) } }
    private static func cannotCompile(_ url: URL) -> MLModelError { cannot("The model “\(url.deletingPathExtension().lastPathComponent)” can’t be compiled", .io) }

    open class var availableComputeDevices: [MLComputeDevice] { MLComputeDevice.allComputeDevices }

    private var refusal: MLModelError { cannot("There is no prediction") }
    // Apple's have `async` twins, which code for older iPhones doesn't wait for. Waiting for these is fine.
    open func prediction(from input: any MLFeatureProvider) throws -> any MLFeatureProvider { throw refusal }
    open func prediction(from input: any MLFeatureProvider, options: MLPredictionOptions) throws -> any MLFeatureProvider { throw refusal }
    open func prediction(from inputFeatures: any MLFeatureProvider, using state: MLState) throws -> any MLFeatureProvider { throw refusal }
    open func prediction(from inputFeatures: any MLFeatureProvider, using state: MLState, options: MLPredictionOptions) throws -> any MLFeatureProvider { throw refusal }
    open func prediction(from inputs: [String: MLTensor]) async throws -> [String: MLTensor] { throw refusal }
    open func prediction(from inputs: [String: MLTensor], using state: MLState) async throws -> [String: MLTensor] { throw refusal }
    open func predictions(fromBatch inputBatch: any MLBatchProvider) throws -> any MLBatchProvider { throw refusal }
    open func predictions(from inputBatch: any MLBatchProvider, options: MLPredictionOptions) throws -> any MLBatchProvider { throw refusal }
    open func parameterValue(for key: MLParameterKey) throws -> Any { throw MLModelError(.parameters, "The model has no parameter “\(key)”.") }
    open func makeState() -> MLState { MLState(modelDescription) }
}

/// Calls back a moment later, as an iPhone does.
private func later<Handler>(_ handler: Handler, _ call: @escaping (Handler) -> Void) {
    let answer = Answer(call: { call(handler) })
    DispatchQueue.main.async { answer.call() }
}
private struct Answer: @unchecked Sendable { let call: () -> Void }

/// What a model remembers from one prediction to the next: only zeros here.
open class MLState: NSObject, @unchecked Sendable {
    private let arrays: [String: MLMultiArray]
    init(_ description: MLModelDescription) {
        arrays = description.stateDescriptionsByName.compactMapValues { one in
            one.stateConstraint.flatMap { try? MLMultiArray(shape: $0.bufferShape.map { NSNumber(value: $0) }, dataType: $0.dataType) }
        }
    }
    public func withMultiArray<R>(for stateName: String, _ body: (MLMultiArray) throws -> R) rethrows -> R {
        // A model that isn't in the demo has no states at all. Its app goes on with a single zero.
        try body(arrays[stateName] ?? MLMultiArray(shape: [1], dataType: .float16, strides: [1]))
    }
    public func withMultiArray<R>(_ body: (MLMultiArray) -> R) throws -> R {
        guard arrays.count == 1, let array = arrays.first?.value else { throw MLModelError(.generic, "The model has \(arrays.isEmpty ? "no" : "more than one") state.") }
        return body(array)
    }
}

open class MLModelAsset: NSObject {
    private let file: ModelFile?
    init(file: ModelFile?) { self.file = file }
    public convenience init(specification specificationData: Data) throws { self.init(file: nil) }
    public convenience init(specification specificationData: Data, blobMapping: [URL: Data]) throws { self.init(file: nil) }
    public convenience init(url compiledModelURL: URL) throws { self.init(file: ModelFile(at: compiledModelURL)) }

    public var modelDescription: MLModelDescription {
        get async throws {
            guard let file else { throw cannot("The model can’t be read", .io) }
            return MLModelDescription(file)
        }
    }
    public func modelDescription(of functionName: String) async throws -> MLModelDescription { try await modelDescription }
    public var functionNames: [String] {
        get async throws {
            _ = try await modelDescription
            return []
        }
    }
    @preconcurrency public func modelDescription(completionHandler handler: @escaping @Sendable (MLModelDescription?, (any Error)?) -> Void) {
        let file = file
        later(handler) { handler in file.map { handler(MLModelDescription($0), nil) } ?? handler(nil, cannot("The model can’t be read", .io)) }
    }
    @preconcurrency public func modelDescription(ofFunctionNamed functionName: String, completionHandler handler: @escaping @Sendable (MLModelDescription?, (any Error)?) -> Void) { modelDescription(completionHandler: handler) }
    @preconcurrency public func functionNames(completionHandler handler: @escaping @Sendable ([String]?, (any Error)?) -> Void) {
        let isThere = file != nil
        later(handler) { $0(isThere ? [] : nil, isThere ? nil : cannot("The model can’t be read", .io)) }
    }
}

@available(*, deprecated)
open class MLModelCollection: NSObject {
    open class Entry: NSObject {
        public let modelIdentifier: String
        public let modelURL: URL
        init(_ identifier: String, _ url: URL) { (modelIdentifier, modelURL) = (identifier, url) }
        public func isEqual(to entry: Entry) -> Bool { entry.modelIdentifier == modelIdentifier && entry.modelURL == modelURL }
    }
    public let identifier: String
    open var entries: [String: Entry] { [:] }
    open var deploymentID: String { "" }
    init(_ identifier: String) { self.identifier = identifier }
    public static let didChangeNotification = NSNotification.Name("MLModelCollectionDidChangeNotification")
    @discardableResult
    open class func beginAccessing(identifier: String, completionHandler handler: @escaping (Result<MLModelCollection, any Error>) -> Void) -> Progress {
        later(handler) { $0(.failure(MLModelError(.modelCollection, "There are no model collections in a web browser."))) }
        return Progress(totalUnitCount: 1)
    }
    open class func endAccessing(identifier: String, completionHandler handler: @escaping (Result<Void, any Error>) -> Void) { later(handler) { $0(.success(())) } }
    open class func endAccessing(identifier: String) async throws -> Bool { true }
}

/// Code of the app that a model can call. No model does here.
public protocol MLCustomLayer {
    init(parameters: [String: Any]) throws
    func setWeightData(_ weights: [Data]) throws
    func outputShapes(forInputShapes inputShapes: [[NSNumber]]) throws -> [[NSNumber]]
    func evaluate(inputs: [MLMultiArray], outputs: [MLMultiArray]) throws
    func encode(commandBuffer: any MTLCommandBuffer, inputs: [any MTLTexture], outputs: [any MTLTexture]) throws
}
extension MLCustomLayer {
    public func encode(commandBuffer: any MTLCommandBuffer, inputs: [any MTLTexture], outputs: [any MTLTexture]) throws {}
}
public protocol MLCustomModel {
    init(modelDescription: MLModelDescription, parameters: [String: Any]) throws
    func prediction(from input: any MLFeatureProvider, options: MLPredictionOptions) throws -> any MLFeatureProvider
    func predictions(from inputBatch: any MLBatchProvider, options: MLPredictionOptions) throws -> any MLBatchProvider
}
extension MLCustomModel {
    public func predictions(from inputBatch: any MLBatchProvider, options: MLPredictionOptions) throws -> any MLBatchProvider {
        MLArrayBatchProvider(array: try (0..<inputBatch.count).map { try prediction(from: inputBatch.features(at: $0), options: options) })
    }
}

public protocol MLWritable: NSObjectProtocol { func write(to url: URL) throws }

// MARK: - Training

public enum MLTaskState: Int, Sendable { case suspended = 1, running, cancelling, completed, failed }

open class MLTask: NSObject {
    public let taskIdentifier = UUID().uuidString
    public fileprivate(set) var state = MLTaskState.suspended
    public fileprivate(set) var error: (any Error)?
    open func resume() {}
    open func cancel() { if state != .completed, state != .failed { state = .cancelling } }
}

public struct MLUpdateProgressEvent: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let trainingBegin = MLUpdateProgressEvent(rawValue: 1)
    public static let epochEnd = MLUpdateProgressEvent(rawValue: 2)
    public static let miniBatchEnd = MLUpdateProgressEvent(rawValue: 4)
}

open class MLUpdateProgressHandlers: NSObject {
    let completion: (MLUpdateContext) -> Void
    public init(forEvents interestedEvents: MLUpdateProgressEvent, progressHandler: ((MLUpdateContext) -> Void)?, completionHandler: @escaping (MLUpdateContext) -> Void) { completion = completionHandler }
}

private final class UntrainedModel: MLModel, MLWritable {
    func write(to url: URL) throws { throw cannot("The model can’t be saved", .io) }
}

open class MLUpdateContext: NSObject {
    public let task: MLUpdateTask
    public let model: any MLModel & MLWritable
    public let event: MLUpdateProgressEvent = []
    public let metrics: [MLMetricKey: Any] = [:]
    public let parameters: [MLParameterKey: Any]
    init(_ task: MLUpdateTask, _ url: URL, _ parameters: [MLParameterKey: Any]) { (self.task, model, self.parameters) = (task, UntrainedModel(_inDemo: url), parameters) }
}

/// Fails as soon as it is started, and tells the completion handler why.
open class MLUpdateTask: MLTask {
    private let url: URL, handlers: MLUpdateProgressHandlers, parameters: [MLParameterKey: Any]
    public init(forModelAt modelURL: URL, trainingData: any MLBatchProvider, configuration: MLModelConfiguration?, progressHandlers: MLUpdateProgressHandlers) throws {
        (url, handlers, parameters) = (modelURL, progressHandlers, configuration?.parameters ?? [:])
    }
    public convenience init(forModelAt modelURL: URL, trainingData: any MLBatchProvider, configuration: MLModelConfiguration?, completionHandler: @escaping (MLUpdateContext) -> Void) throws {
        try self.init(forModelAt: modelURL, trainingData: trainingData, configuration: configuration, progressHandlers: MLUpdateProgressHandlers(forEvents: [], progressHandler: nil, completionHandler: completionHandler))
    }
    public convenience init(forModelAt modelURL: URL, trainingData: any MLBatchProvider, progressHandlers: MLUpdateProgressHandlers) throws {
        try self.init(forModelAt: modelURL, trainingData: trainingData, configuration: nil, progressHandlers: progressHandlers)
    }
    public convenience init(forModelAt modelURL: URL, trainingData: any MLBatchProvider, completionHandler: @escaping (MLUpdateContext) -> Void) throws {
        try self.init(forModelAt: modelURL, trainingData: trainingData, configuration: nil, completionHandler: completionHandler)
    }
    open override func resume() { resume(withParameters: [:]) }
    open func resume(withParameters updateParameters: [MLParameterKey: Any]) {
        guard state == .suspended else { return }
        state = .running
        let context = MLUpdateContext(self, url, parameters.merging(updateParameters) { $1 })
        later(handlers.completion) { completion in
            context.task.state = .failed
            context.task.error = cannot("The model can’t be trained", .update)
            completion(context)
        }
    }
}

// MARK: - Where a model would run

public protocol MLComputeDeviceProtocol: NSObjectProtocol {}
public final class MLCPUComputeDevice: NSObject, MLComputeDeviceProtocol, @unchecked Sendable {}
public final class MLGPUComputeDevice: NSObject, MLComputeDeviceProtocol, @unchecked Sendable {
    public var metalDevice: (any MTLDevice)! { nil }
}
public final class MLNeuralEngineComputeDevice: NSObject, MLComputeDeviceProtocol, @unchecked Sendable {
    public var totalCoreCount: Int { 0 }
}
public enum MLComputeDevice: Hashable, Sendable {
    case cpu(MLCPUComputeDevice), gpu(MLGPUComputeDevice), neuralEngine(MLNeuralEngineComputeDevice)
    private static let processor = MLCPUComputeDevice()
    public static var allComputeDevices: [MLComputeDevice] { [.cpu(processor)] }
}

public final class MLComputePlan {
    public struct Cost: Sendable { public let weight: Double }
    public struct DeviceUsage: Sendable {
        public let supported: [MLComputeDevice]
        public let preferred: MLComputeDevice
    }
    public let modelStructure = MLModelStructure.unsupported
    private init() {}
    public static func load(contentsOf url: URL, configuration: MLModelConfiguration) async throws -> MLComputePlan { throw cannotLoad(url) }
    public static func load(asset: MLModelAsset, configuration: MLModelConfiguration) async throws -> MLComputePlan { throw cannot("The model can’t be loaded", .io) }
    public func deviceUsage(for layer: MLModelStructure.NeuralNetwork.Layer) -> DeviceUsage? { nil }
    public func deviceUsage(for operation: MLModelStructure.Program.Operation) -> DeviceUsage? { nil }
    public func estimatedCost(of operation: MLModelStructure.Program.Operation) -> Cost? { nil }
}

public enum MLModelStructure: Sendable {
    case neuralNetwork(NeuralNetwork), program(Program), pipeline(Pipeline), unsupported

    public static func load(contentsOf url: URL) async throws -> MLModelStructure { throw cannotLoad(url) }
    public static func load(asset: MLModelAsset) async throws -> MLModelStructure { throw cannot("The model can’t be loaded", .io) }

    public struct NeuralNetwork: Sendable {
        public struct Layer: Sendable {
            public let name: String, type: String
            public let inputNames: [String], outputNames: [String]
        }
        public let layers: [Layer]
    }
    public struct Pipeline: Sendable {
        public let subModelNames: [String]
        public let subModels: [MLModelStructure]
    }
    public struct Program: Sendable {
        public struct Value: Sendable {}
        public struct ValueType: Sendable {}
        public struct NamedValueType: Sendable {
            public let name: String
            public let type: ValueType
        }
        public enum Binding: Sendable { case name(String), value(Value) }
        public struct Argument: Sendable { public let bindings: [Binding] }
        public struct Operation: Sendable {
            public let operatorName: String
            public let inputs: [String: Argument]
            public let outputs: [NamedValueType]
            public let blocks: [Block]
        }
        public struct Block: Sendable {
            public let inputs: [NamedValueType]
            public let outputNames: [String]
            public let operations: [Operation]
        }
        public struct Function: Sendable {
            public let inputs: [NamedValueType]
            public let block: Block
        }
        public let functions: [String: Function]
    }
}
