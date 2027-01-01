import CoreVideo
import Foundation

/// What the build writes about a model, in the place of the compiled one.
struct ModelFile: Decodable {
    struct Feature: Decodable {
        var name: String
        var type: String
        var text: String?
        var optional: Bool?
        var shape: [Int]?
        var data: Int?
        var shapes: [[Int]]?
        /// The smallest and biggest size of each axis, or of a list. -1 stands for no end.
        var ranges: [[Int]]?
        var gray: Int?
        var of: String?
    }
    var name: String?
    var inputs: [Feature] = []
    var outputs: [Feature] = []
    var states: [Feature]?
    var training: [Feature]?
    var predicted: String?
    var probabilities: String?
    var labels: [String]?
    var numbers: [Int64]?
    var updatable: Bool?
    var metadata: [String: String]?
    var own: [String: String]?

    init() {}
    init?(at url: URL) {
        guard let data = try? Data(contentsOf: url.appendingPathComponent("model.json")), let file = try? JSONDecoder().decode(ModelFile.self, from: data) else { return nil }
        self = file
    }
}

public enum MLImageSizeConstraintType: Int, Sendable { case unspecified = 0, enumerated = 2, range = 3 }
public enum MLMultiArrayShapeConstraintType: Int, Sendable { case unspecified = 1, enumerated = 2, range = 3 }

private func range(_ ends: [Int]) -> NSRange { NSRange(location: ends[0], length: ends[1] < 0 ? Int.max : ends[1] - ends[0] + 1) }

/// The parts of a description can be archived on an iPhone. Here they come from the model only.
open class MLImageSize: NSObject {
    public let pixelsWide: Int, pixelsHigh: Int
    init(_ size: [Int]) { (pixelsWide, pixelsHigh) = (size[0], size[1]) }
}
open class MLImageSizeConstraint: NSObject {
    public let type: MLImageSizeConstraintType
    public let pixelsWideRange: NSRange, pixelsHighRange: NSRange
    public let enumeratedImageSizes: [MLImageSize]
    init(_ feature: ModelFile.Feature) {
        let sizes = feature.shapes ?? [], own = feature.shape ?? [0, 0]
        type = feature.ranges != nil ? .range : sizes.isEmpty ? .unspecified : .enumerated
        enumeratedImageSizes = sizes.map(MLImageSize.init)
        pixelsWideRange = range(feature.ranges?[0] ?? [own[0], own[0]])
        pixelsHighRange = range(feature.ranges?[1] ?? [own[1], own[1]])
    }
}
open class MLImageConstraint: NSObject {
    public let pixelsWide: Int, pixelsHigh: Int
    public let pixelFormatType: OSType
    public let sizeConstraint: MLImageSizeConstraint
    init(_ feature: ModelFile.Feature) {
        (pixelsWide, pixelsHigh) = (feature.shape?[0] ?? 0, feature.shape?[1] ?? 0)
        pixelFormatType = feature.gray == 16 ? kCVPixelFormatType_OneComponent16Half : feature.gray == 8 ? kCVPixelFormatType_OneComponent8 : kCVPixelFormatType_32BGRA
        sizeConstraint = MLImageSizeConstraint(feature)
    }
}

open class MLMultiArrayShapeConstraint: NSObject {
    public let type: MLMultiArrayShapeConstraintType
    public let sizeRangeForDimension: [NSValue]
    public let enumeratedShapes: [[NSNumber]]
    init(_ feature: ModelFile.Feature) {
        let shapes = feature.shapes ?? []
        type = feature.ranges != nil ? .range : shapes.isEmpty ? .unspecified : .enumerated
        sizeRangeForDimension = (feature.ranges ?? (feature.shape ?? []).map { [$0, $0] }).map { NSValue(range: range($0)) }
        enumeratedShapes = shapes.map { $0.map { NSNumber(value: $0) } }
    }
}
open class MLMultiArrayConstraint: NSObject {
    public let shape: [NSNumber]
    public let dataType: MLMultiArrayDataType
    public let shapeConstraint: MLMultiArrayShapeConstraint
    init(_ feature: ModelFile.Feature) {
        shape = (feature.shape ?? []).map { NSNumber(value: $0) }
        dataType = feature.data.flatMap(MLMultiArrayDataType.init) ?? .double
        shapeConstraint = MLMultiArrayShapeConstraint(feature)
    }
}
open class MLStateConstraint: NSObject {
    public let bufferShape: [Int]
    public let dataType: MLMultiArrayDataType
    init(_ feature: ModelFile.Feature) {
        bufferShape = feature.shape ?? []
        dataType = feature.data.flatMap(MLMultiArrayDataType.init) ?? .float16
    }
}
open class MLDictionaryConstraint: NSObject {
    public let keyType: MLFeatureType
    init(_ feature: ModelFile.Feature) { keyType = feature.of == "int64" ? .int64 : .string }
}
open class MLSequenceConstraint: NSObject {
    public let valueDescription: MLFeatureDescription
    public let countRange: NSRange
    init(_ feature: ModelFile.Feature) {
        valueDescription = MLFeatureDescription(ModelFile.Feature(name: "", type: feature.of ?? "string"))
        countRange = range(feature.ranges?[0] ?? [0, -1])
    }
}
open class MLNumericConstraint: NSObject {
    public let minNumber: NSNumber, maxNumber: NSNumber
    public let enumeratedNumbers: Set<NSNumber>?
    init(_ low: NSNumber, _ high: NSNumber) { (minNumber, maxNumber, enumeratedNumbers) = (low, high, nil) }
}

open class MLFeatureDescription: NSObject, NSCopying {
    public let name: String
    public let type: MLFeatureType
    public let isOptional: Bool
    public let imageConstraint: MLImageConstraint?
    public let multiArrayConstraint: MLMultiArrayConstraint?
    public let dictionaryConstraint: MLDictionaryConstraint?
    public let sequenceConstraint: MLSequenceConstraint?
    public let stateConstraint: MLStateConstraint?

    init(_ feature: ModelFile.Feature) {
        let types: [String: MLFeatureType] = ["int64": .int64, "double": .double, "string": .string, "image": .image, "multiArray": .multiArray, "dictionary": .dictionary, "sequence": .sequence, "state": .state]
        name = feature.name
        type = types[feature.type] ?? .invalid
        isOptional = feature.optional ?? false
        imageConstraint = type == .image ? MLImageConstraint(feature) : nil
        multiArrayConstraint = type == .multiArray ? MLMultiArrayConstraint(feature) : nil
        dictionaryConstraint = type == .dictionary ? MLDictionaryConstraint(feature) : nil
        sequenceConstraint = type == .sequence ? MLSequenceConstraint(feature) : nil
        stateConstraint = type == .state ? MLStateConstraint(feature) : nil
    }

    open func isAllowedValue(_ value: MLFeatureValue) -> Bool {
        guard value.type == type else { return false }
        if value.isUndefined { return isOptional }
        func fits(_ sizes: [Int], _ ranges: [NSRange]) -> Bool { sizes.count == ranges.count && zip(sizes, ranges).allSatisfy { NSLocationInRange($0, $1) } }
        if let constraint = multiArrayConstraint, let array = value.multiArrayValue {
            guard array.dataType == constraint.dataType else { return false }
            if constraint.shapeConstraint.type == .enumerated { return constraint.shapeConstraint.enumeratedShapes.contains(array.shape) }
            return constraint.shape.isEmpty || fits(array.sizes, constraint.shapeConstraint.sizeRangeForDimension.map(\.rangeValue))
        }
        if let constraint = imageConstraint, let image = value.imageBufferValue {
            let size = [CVPixelBufferGetWidth(image), CVPixelBufferGetHeight(image)], sizes = constraint.sizeConstraint
            if sizes.type == .enumerated { return sizes.enumeratedImageSizes.contains { [$0.pixelsWide, $0.pixelsHigh] == size } }
            return fits(size, [sizes.pixelsWideRange, sizes.pixelsHighRange])
        }
        if let constraint = sequenceConstraint, let list = value.sequenceValue {
            return list.type == constraint.valueDescription.type && NSLocationInRange(max(list.stringValues.count, list.int64Values.count), constraint.countRange)
        }
        return true
    }
    open override var description: String { "\(name) : \(type)\(isOptional ? "?" : "")" }
    public func copy(with zone: NSZone? = nil) -> Any { self }
}

public struct MLModelMetadataKey: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let description = MLModelMetadataKey(rawValue: "MLModelDescriptionKey")
    public static let versionString = MLModelMetadataKey(rawValue: "MLModelVersionStringKey")
    public static let author = MLModelMetadataKey(rawValue: "MLModelAuthorKey")
    public static let license = MLModelMetadataKey(rawValue: "MLModelLicenseKey")
    public static let creatorDefinedKey = MLModelMetadataKey(rawValue: "MLModelCreatorDefinedKey")
}

open class MLModelDescription: NSObject {
    public let inputDescriptionsByName: [String: MLFeatureDescription]
    public let outputDescriptionsByName: [String: MLFeatureDescription]
    public let stateDescriptionsByName: [String: MLFeatureDescription]
    public let trainingInputDescriptionsByName: [String: MLFeatureDescription]
    public let predictedFeatureName: String?
    public let predictedProbabilitiesName: String?
    public let metadata: [MLModelMetadataKey: Any]
    public let classLabels: [Any]?
    public let isUpdatable: Bool
    public var parameterDescriptionsByKey: [MLParameterKey: MLParameterDescription] { [:] }

    init(_ file: ModelFile) {
        func named(_ features: [ModelFile.Feature]?) -> [String: MLFeatureDescription] { Dictionary((features ?? []).map { ($0.name, MLFeatureDescription($0)) }) { first, _ in first } }
        inputDescriptionsByName = named(file.inputs)
        outputDescriptionsByName = named(file.outputs)
        stateDescriptionsByName = named(file.states)
        trainingInputDescriptionsByName = named(file.training)
        (predictedFeatureName, predictedProbabilitiesName, isUpdatable) = (file.predicted, file.probabilities, file.updatable ?? false)
        classLabels = file.labels ?? file.numbers
        var metadata: [MLModelMetadataKey: Any] = [.creatorDefinedKey: file.own ?? [:]]
        for (key, name) in [(MLModelMetadataKey.description, "description"), (.versionString, "version"), (.author, "author"), (.license, "license")] { metadata[key] = file.metadata?[name] ?? "" }
        self.metadata = metadata
    }
}

// MARK: - Parameters

open class MLKey: NSObject, NSCopying {
    public let name: String
    public let scope: String?
    init(_ name: String, _ scope: String? = nil) { (self.name, self.scope) = (name, scope) }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? MLKey else { return false }
        return Swift.type(of: other) == Swift.type(of: self) && other.name == name && other.scope == scope
    }
    open override var hash: Int { name.hashValue }
    open override var description: String { scope.map { "\($0).\(name)" } ?? name }
    public func copy(with zone: NSZone? = nil) -> Any { self }
}
public final class MLParameterKey: MLKey, @unchecked Sendable {
    public static var learningRate: MLParameterKey { .init("learningRate") }
    public static var momentum: MLParameterKey { .init("momentum") }
    public static var miniBatchSize: MLParameterKey { .init("miniBatchSize") }
    public static var beta1: MLParameterKey { .init("beta1") }
    public static var beta2: MLParameterKey { .init("beta2") }
    public static var eps: MLParameterKey { .init("eps") }
    public static var epochs: MLParameterKey { .init("epochs") }
    public static var shuffle: MLParameterKey { .init("shuffle") }
    public static var seed: MLParameterKey { .init("seed") }
    public static var numberOfNeighbors: MLParameterKey { .init("numberOfNeighbors") }
    public static var weights: MLParameterKey { .init("weights") }
    public static var biases: MLParameterKey { .init("biases") }
    public static var linkedModelFileName: MLParameterKey { .init("linkedModelFileName") }
    public static var linkedModelSearchPath: MLParameterKey { .init("linkedModelSearchPath") }
    public func scoped(to scope: String) -> MLParameterKey { MLParameterKey(name, scope) }
}
public final class MLMetricKey: MLKey, @unchecked Sendable {
    public static var lossValue: MLMetricKey { .init("lossValue") }
    public static var epochIndex: MLMetricKey { .init("epochIndex") }
    public static var miniBatchIndex: MLMetricKey { .init("miniBatchIndex") }
}
open class MLParameterDescription: NSObject {
    public let key: MLParameterKey
    public let defaultValue: Any
    public let numericConstraint: MLNumericConstraint?
    init(_ key: MLParameterKey, _ value: Any) { (self.key, defaultValue, numericConstraint) = (key, value, nil) }
}
