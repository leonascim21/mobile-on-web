import CoreGraphics
import CoreVideo
import Foundation
import ImageIO

public enum MLFeatureType: Int, Sendable { case invalid = 0, int64, double, string, image, multiArray, dictionary, sequence, state }

/// One value that goes into a model or comes out of it.
open class MLFeatureValue: NSObject, NSCopying, NSSecureCoding {
    enum Content {
        case nothing, int64(Int64), double(Double), string(String), image(CVPixelBuffer), multiArray(MLMultiArray), dictionary([AnyHashable: NSNumber]), sequence(MLSequence)
    }
    let content: Content
    public let type: MLFeatureType

    init(_ type: MLFeatureType, _ content: Content) { (self.type, self.content) = (type, content) }

    public convenience init(int64 value: Int64) { self.init(.int64, .int64(value)) }
    public convenience init(double value: Double) { self.init(.double, .double(value)) }
    public convenience init(string value: String) { self.init(.string, .string(value)) }
    public convenience init(multiArray value: MLMultiArray) { self.init(.multiArray, .multiArray(value)) }
    public convenience init(pixelBuffer value: CVPixelBuffer) { self.init(.image, .image(value)) }
    public convenience init(sequence: MLSequence) { self.init(.sequence, .sequence(sequence)) }
    public convenience init(undefined type: MLFeatureType) { self.init(type, .nothing) }
    public convenience init<Scalar: MLShapedArrayScalar>(shapedArray: MLShapedArray<Scalar>) { self.init(multiArray: MLMultiArray(shapedArray)) }
    public convenience init(dictionary value: [AnyHashable: NSNumber]) throws {
        let keys = value.keys.map(\.base)
        guard keys.allSatisfy({ $0 is String }) || keys.allSatisfy({ MLFeatureValue.integer($0) != nil }) else {
            throw MLModelError(.featureType, "The keys of a dictionary feature have to be all strings or all whole numbers.")
        }
        self.init(.dictionary, .dictionary(value))
    }
    // Swift can only turn these into the one above where there is an Objective-C runtime.
    @_disfavoredOverload
    public convenience init<Key: Hashable, Number: BinaryFloatingPoint>(dictionary value: [Key: Number]) throws {
        try self.init(dictionary: Dictionary(uniqueKeysWithValues: value.map { (AnyHashable($0), NSNumber(value: Double($1))) }))
    }
    @_disfavoredOverload
    public convenience init<Key: Hashable, Number: BinaryInteger>(dictionary value: [Key: Number]) throws {
        try self.init(dictionary: Dictionary(uniqueKeysWithValues: value.map { (AnyHashable($0), NSNumber(value: Int64($1))) }))
    }
    /// A plain value, as `MLDictionaryFeatureProvider` takes it.
    static func from(_ value: Any) -> MLFeatureValue? {
        switch value {
        case let value as MLFeatureValue: return value
        case let value as MLMultiArray: return MLFeatureValue(multiArray: value)
        case let value as CVPixelBuffer: return MLFeatureValue(pixelBuffer: value)
        case let value as MLSequence: return MLFeatureValue(sequence: value)
        case let value as String: return MLFeatureValue(string: value)
        case let value as Double: return MLFeatureValue(double: value)
        case let value as Float: return MLFeatureValue(double: Double(value))
        case let value as Bool: return MLFeatureValue(int64: value ? 1 : 0)
        case let value as NSNumber:
            let whole = value.int64Value
            return Double(whole) == value.doubleValue ? MLFeatureValue(int64: whole) : MLFeatureValue(double: value.doubleValue)
        case let value as [AnyHashable: NSNumber]: return try? MLFeatureValue(dictionary: value)
        case let value as [AnyHashable: Any]:
            var numbers: [AnyHashable: NSNumber] = [:]
            for (key, one) in value {
                guard let one = from(one) else { return nil }
                switch one.content {
                case .int64(let number): numbers[key] = NSNumber(value: number)
                case .double(let number): numbers[key] = NSNumber(value: number)
                default: return nil
                }
            }
            return try? MLFeatureValue(dictionary: numbers)
        default: return integer(value).map { MLFeatureValue(int64: $0) }
        }
    }
    static func integer(_ value: Any) -> Int64? {
        if let number = value as? NSNumber { return number.int64Value }
        return (value as? any BinaryInteger).map { Int64(truncatingIfNeeded: $0) }
    }

    public var isUndefined: Bool { if case .nothing = content { true } else { false } }
    public var int64Value: Int64 { if case .int64(let value) = content { value } else { 0 } }
    public var doubleValue: Double { if case .double(let value) = content { value } else { 0 } }
    public var stringValue: String { if case .string(let value) = content { value } else { "" } }
    public var multiArrayValue: MLMultiArray? { if case .multiArray(let value) = content { value } else { nil } }
    public var imageBufferValue: CVPixelBuffer? { if case .image(let value) = content { value } else { nil } }
    public var dictionaryValue: [AnyHashable: NSNumber] { if case .dictionary(let value) = content { value } else { [:] } }
    // For the classes made from models: an iPhone's own code turns the numbers into Swift's by itself.
    public var _byString: [String: Double] { Dictionary(uniqueKeysWithValues: dictionaryValue.compactMap { key, value in (key.base as? String).map { ($0, value.doubleValue) } }) }
    public var _byInteger: [Int64: Double] { Dictionary(uniqueKeysWithValues: dictionaryValue.compactMap { key, value in MLFeatureValue.integer(key.base).map { ($0, value.doubleValue) } }) }
    public var sequenceValue: MLSequence? { if case .sequence(let value) = content { value } else { nil } }
    public func shapedArrayValue<Scalar: MLShapedArrayScalar>(of type: Scalar.Type) -> MLShapedArray<Scalar>? {
        multiArrayValue.flatMap { $0.dataType == type.multiArrayDataType ? MLShapedArray($0) : nil }
    }

    public func isEqual(to value: MLFeatureValue) -> Bool { isEqual(value) }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? MLFeatureValue, other.type == type else { return false }
        switch (content, other.content) {
        case (.nothing, .nothing): return true
        case (.int64(let a), .int64(let b)): return a == b
        case (.double(let a), .double(let b)): return a == b
        case (.string(let a), .string(let b)): return a == b
        case (.image(let a), .image(let b)): return a === b
        case (.multiArray(let a), .multiArray(let b)): return a == b
        case (.dictionary(let a), .dictionary(let b)): return a == b
        case (.sequence(let a), .sequence(let b)): return a == b
        default: return false
        }
    }
    open override var hash: Int { type.rawValue }
    open override var description: String {
        switch content {
        case .nothing: "\(type) : undefined"
        case .int64(let value): "Int64 : \(value)"
        case .double(let value): "Double : \(value)"
        case .string(let value): "String : \(value)"
        case .image(let value): "Image : \(CVPixelBufferGetWidth(value)) × \(CVPixelBufferGetHeight(value))"
        case .multiArray(let value): "MultiArray : \(value)"
        case .dictionary(let value): "Dictionary : \(value)"
        case .sequence(let value): "Sequence : \(value)"
        }
    }

    public func copy(with zone: NSZone? = nil) -> Any { self }
    public static var supportsSecureCoding: Bool { true }
    public func encode(with coder: NSCoder) {
        coder.encode(type.rawValue, forKey: "type")
        switch content {
        case .int64(let value): coder.encode(value, forKey: "value")
        case .double(let value): coder.encode(value, forKey: "value")
        case .string(let value): coder.encode(value, forKey: "value")
        case .multiArray(let value): coder.encode(value, forKey: "value")
        default: break
        }
    }
    public required convenience init?(coder: NSCoder) {
        switch MLFeatureType(rawValue: coder.decodeInteger(forKey: "type")) {
        case .int64: self.init(int64: coder.decodeInt64(forKey: "value"))
        case .double: self.init(double: coder.decodeDouble(forKey: "value"))
        case .string: self.init(string: coder.decodeObject(forKey: "value") as? String ?? "")
        case .multiArray:
            guard let value = coder.decodeObject(of: MLMultiArray.self, forKey: "value") else { return nil }
            self.init(multiArray: value)
        default: return nil
        }
    }
}

// MARK: - Pictures

extension MLFeatureValue {
    public struct ImageOption: RawRepresentable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public init(_ rawValue: String) { self.rawValue = rawValue }
        /// The part of the picture to use, with sizes from 0 to 1 that count from the bottom left.
        public static let cropRect = ImageOption("MLFeatureValueImageOptionCropRect")
        /// Vision's way to fit a picture: 0 cuts out the middle, 1 shows all of it, 2 stretches it.
        public static let cropAndScale = ImageOption("MLFeatureValueImageOptionCropAndScale")
    }

    public convenience init(cgImage: CGImage, pixelsWide: Int, pixelsHigh: Int, pixelFormatType: OSType, options: [ImageOption: Any]? = nil) throws {
        try self.init(cgImage: cgImage, orientation: .up, pixelsWide: pixelsWide, pixelsHigh: pixelsHigh, pixelFormatType: pixelFormatType, options: options)
    }
    public convenience init(cgImage: CGImage, constraint: MLImageConstraint, options: [ImageOption: Any]? = nil) throws {
        try self.init(cgImage: cgImage, orientation: .up, constraint: constraint, options: options)
    }
    public convenience init(cgImage: CGImage, orientation: CGImagePropertyOrientation, constraint: MLImageConstraint, options: [ImageOption: Any]? = nil) throws {
        try self.init(cgImage: cgImage, orientation: orientation, pixelsWide: constraint.pixelsWide, pixelsHigh: constraint.pixelsHigh, pixelFormatType: constraint.pixelFormatType, options: options)
    }
    public convenience init(imageAt url: URL, pixelsWide: Int, pixelsHigh: Int, pixelFormatType: OSType, options: [ImageOption: Any]? = nil) throws {
        try self.init(imageAt: url, orientation: .up, pixelsWide: pixelsWide, pixelsHigh: pixelsHigh, pixelFormatType: pixelFormatType, options: options)
    }
    public convenience init(imageAt url: URL, constraint: MLImageConstraint, options: [ImageOption: Any]? = nil) throws {
        try self.init(imageAt: url, orientation: .up, constraint: constraint, options: options)
    }
    public convenience init(imageAt url: URL, orientation: CGImagePropertyOrientation, constraint: MLImageConstraint, options: [ImageOption: Any]? = nil) throws {
        try self.init(imageAt: url, orientation: orientation, pixelsWide: constraint.pixelsWide, pixelsHigh: constraint.pixelsHigh, pixelFormatType: constraint.pixelFormatType, options: options)
    }
    public convenience init(imageAt url: URL, orientation: CGImagePropertyOrientation, pixelsWide: Int, pixelsHigh: Int, pixelFormatType: OSType, options: [ImageOption: Any]? = nil) throws {
        guard let source = CGImageSourceCreateWithURL(url, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw MLModelError(.generic, "There is no picture at \(url.path).") }
        try self.init(cgImage: image, orientation: orientation, pixelsWide: pixelsWide, pixelsHigh: pixelsHigh, pixelFormatType: pixelFormatType, options: options)
    }
    public convenience init(cgImage: CGImage, orientation: CGImagePropertyOrientation, pixelsWide: Int, pixelsHigh: Int, pixelFormatType: OSType, options: [ImageOption: Any]? = nil) throws {
        var buffer: CVPixelBuffer?
        CVPixelBufferCreate(nil, pixelsWide, pixelsHigh, pixelFormatType, nil, &buffer)
        guard let buffer else { throw MLModelError(.generic, "A picture of \(pixelsWide) × \(pixelsHigh) pixels in this format can’t be made.") }
        try MLFeatureValue.draw(cgImage, orientation, into: buffer, options ?? [:])
        self.init(pixelBuffer: buffer)
    }

    private static func draw(_ image: CGImage, _ orientation: CGImagePropertyOrientation, into buffer: CVPixelBuffer, _ options: [ImageOption: Any]) throws {
        let width = CVPixelBufferGetWidth(buffer), height = CVPixelBufferGetHeight(buffer), turned = orientation.rawValue > 4
        // The picture is drawn as it is stored, and turned while its pixels are copied.
        let across = turned ? height : width, down = turned ? width : height
        var size = CGSize(width: image.width, height: image.height), source = image
        if let rect = options[.cropRect] as? CGRect {
            guard let part = image.cropping(to: CGRect(x: rect.minX * size.width, y: (1 - rect.maxY) * size.height, width: rect.width * size.width, height: rect.height * size.height)) else {
                throw MLModelError(.generic, "The part to use is outside the picture.")
            }
            (source, size) = (part, CGSize(width: part.width, height: part.height))
        }
        var frame = CGRect(x: 0, y: 0, width: across, height: down)
        let way = options[.cropAndScale].flatMap(integer) ?? 2
        if way < 2, size.width > 0, size.height > 0 {
            let fits = [Double(across) / size.width, Double(down) / size.height], scale = way == 0 ? fits.max()! : fits.min()!
            frame = CGRect(x: (Double(across) - size.width * scale) / 2, y: (Double(down) - size.height * scale) / 2, width: size.width * scale, height: size.height * scale)
        }
        var pixels = [UInt8](repeating: 0, count: across * down * 4)
        pixels.withUnsafeMutableBytes { bytes in
            CGContext(data: bytes.baseAddress, width: across, height: down, bitsPerComponent: 8, bytesPerRow: across * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)?
                .draw(source, in: frame)
        }
        let target = CVPixelBufferGetBaseAddress(buffer)!, row = CVPixelBufferGetBytesPerRow(buffer), format = CVPixelBufferGetPixelFormatType(buffer)
        for y in 0..<height {
            for x in 0..<width {
                let (sx, sy) = switch orientation {
                case .up: (x, y)
                case .upMirrored: (width - 1 - x, y)
                case .down: (width - 1 - x, height - 1 - y)
                case .downMirrored: (x, height - 1 - y)
                case .leftMirrored: (y, x)
                case .right: (y, width - 1 - x)
                case .rightMirrored: (height - 1 - y, width - 1 - x)
                case .left: (height - 1 - y, x)
                }
                let at = (sy * across + sx) * 4
                let (red, green, blue, alpha) = (pixels[at], pixels[at + 1], pixels[at + 2], pixels[at + 3])
                let grey = Float(Int(red) * 299 + Int(green) * 587 + Int(blue) * 114) / 1000
                func put(_ bytes: UInt8...) { for (index, byte) in bytes.enumerated() { target.storeBytes(of: byte, toByteOffset: y * row + x * bytes.count + index, as: UInt8.self) } }
                switch format {
                case kCVPixelFormatType_32BGRA: put(blue, green, red, alpha)
                case kCVPixelFormatType_32ARGB: put(alpha, red, green, blue)
                case kCVPixelFormatType_32ABGR: put(alpha, blue, green, red)
                case kCVPixelFormatType_32RGBA: put(red, green, blue, alpha)
                case kCVPixelFormatType_24RGB: put(red, green, blue)
                case kCVPixelFormatType_24BGR: put(blue, green, red)
                case kCVPixelFormatType_OneComponent8: put(UInt8(grey.rounded()))
                case kCVPixelFormatType_OneComponent16Half: target.storeBytes(of: Float16(grey / 255), toByteOffset: y * row + x * 2, as: Float16.self)
                case kCVPixelFormatType_OneComponent32Float: target.storeBytes(of: grey / 255, toByteOffset: y * row + x * 4, as: Float.self)
                default: throw MLModelError(.generic, "A picture can’t be made in this pixel format.")
                }
            }
        }
    }
}

// MARK: - Lists

open class MLSequence: NSObject, NSSecureCoding {
    public let type: MLFeatureType
    public let stringValues: [String]
    public let int64Values: [NSNumber]
    private init(_ type: MLFeatureType, _ strings: [String], _ numbers: [NSNumber]) { (self.type, stringValues, int64Values) = (type, strings, numbers) }

    public convenience init(empty type: MLFeatureType) { self.init(type, [], []) }
    public convenience init(strings stringValues: [String]) { self.init(.string, stringValues, []) }
    public convenience init(int64s int64Values: [NSNumber]) { self.init(.int64, [], int64Values) }

    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? MLSequence else { return false }
        return other.type == type && other.stringValues == stringValues && other.int64Values == int64Values
    }
    open override var hash: Int { stringValues.count + int64Values.count }
    open override var description: String { type == .string ? "\(stringValues)" : "\(int64Values)" }
    public static var supportsSecureCoding: Bool { true }
    public func encode(with coder: NSCoder) {
        coder.encode(type.rawValue, forKey: "type")
        coder.encode(type == .string ? stringValues : int64Values.map(\.stringValue), forKey: "values")
    }
    public required convenience init?(coder: NSCoder) {
        guard let type = MLFeatureType(rawValue: coder.decodeInteger(forKey: "type")), let values = coder.decodeObject(forKey: "values") as? [String] else { return nil }
        self.init(type, type == .string ? values : [], type == .string ? [] : values.map { NSNumber(value: Int64($0) ?? 0) })
    }
}

// MARK: - Providers

public protocol MLFeatureProvider {
    var featureNames: Set<String> { get }
    func featureValue(for featureName: String) -> MLFeatureValue?
}

open class MLDictionaryFeatureProvider: NSObject, MLFeatureProvider, NSSecureCoding {
    public let dictionary: [String: MLFeatureValue]
    public init(dictionary: [String: Any]) throws {
        self.dictionary = try Dictionary(uniqueKeysWithValues: dictionary.map { name, value in
            guard let feature = MLFeatureValue.from(value) else { throw MLModelError(.featureType, "The value of “\(name)” can’t go into a model.") }
            return (name, feature)
        })
    }
    public subscript(_ featureName: String) -> MLFeatureValue? { dictionary[featureName] }
    open var featureNames: Set<String> { Set(dictionary.keys) }
    open func featureValue(for featureName: String) -> MLFeatureValue? { dictionary[featureName] }
    open override var description: String { "\(dictionary)" }

    public static var supportsSecureCoding: Bool { true }
    public func encode(with coder: NSCoder) {
        coder.encode(dictionary.keys.sorted(), forKey: "names")
        for (name, value) in dictionary { coder.encode(value, forKey: "value \(name)") }
    }
    public required init?(coder: NSCoder) {
        guard let names = coder.decodeObject(forKey: "names") as? [String] else { return nil }
        dictionary = Dictionary(uniqueKeysWithValues: names.compactMap { name in coder.decodeObject(of: MLFeatureValue.self, forKey: "value \(name)").map { (name, $0) } })
    }
}
extension MLDictionaryFeatureProvider: Sequence {
    public func makeIterator() -> IndexingIterator<[String]> { dictionary.keys.sorted().makeIterator() }
}

public protocol MLBatchProvider {
    var count: Int { get }
    func features(at index: Int) -> any MLFeatureProvider
}

open class MLArrayBatchProvider: NSObject, MLBatchProvider {
    public let array: [any MLFeatureProvider]
    public init(array: [any MLFeatureProvider]) { self.array = array }
    public convenience init(dictionary: [String: [Any]]) throws {
        let count = dictionary.first?.value.count ?? 0
        guard dictionary.values.allSatisfy({ $0.count == count }) else { throw MLModelError(.generic, "Each feature of a batch needs as many values as the others.") }
        self.init(array: try (0..<count).map { index in try MLDictionaryFeatureProvider(dictionary: dictionary.mapValues { $0[index] }) })
    }
    open var count: Int { array.count }
    open func features(at index: Int) -> any MLFeatureProvider { array[index] }
}

/// A feature value that can go from one task to another.
public struct MLSendableFeatureValue: Sendable, Equatable {
    enum Content: Sendable, Equatable {
        case undefined(MLFeatureType), integer(Int), float(Float), float16(Float16), double(Double), string(String), strings([String]), integers([Int])
        case byInteger([Int: Double]), byString([String: Double])
        case doubles(MLShapedArray<Double>), floats(MLShapedArray<Float>), halves(MLShapedArray<Float16>), wholes(MLShapedArray<Int32>), bytes(MLShapedArray<Int8>)
    }
    let content: Content
    public init(_ value: Int) { content = .integer(value) }
    public init(_ value: Float) { content = .float(value) }
    public init(_ value: Float16) { content = .float16(value) }
    public init(_ value: Double) { content = .double(value) }
    public init(_ value: String) { content = .string(value) }
    public init(_ value: [String]) { content = .strings(value) }
    public init(_ value: [Int]) { content = .integers(value) }
    public init(_ value: [Int: Double]) { content = .byInteger(value) }
    public init(_ value: [String: Double]) { content = .byString(value) }
    public init(undefined type: MLFeatureType) { content = .undefined(type) }
    public init<Scalar: MLShapedArrayScalar>(_ value: MLShapedArray<Scalar>) {
        content = switch value {
        case let value as MLShapedArray<Double>: .doubles(value)
        case let value as MLShapedArray<Float>: .floats(value)
        case let value as MLShapedArray<Float16>: .halves(value)
        case let value as MLShapedArray<Int32>: .wholes(value)
        case let value as MLShapedArray<Int8>: .bytes(value)
        default: .undefined(.multiArray)
        }
    }
    /// Nil for a picture, which stays where it is.
    public init?(_ value: MLFeatureValue) {
        switch value.content {
        case .nothing: content = .undefined(value.type)
        case .int64(let value): content = .integer(Int(truncatingIfNeeded: value))
        case .double(let value): content = .double(value)
        case .string(let value): content = .string(value)
        case .sequence(let value): content = value.type == .string ? .strings(value.stringValues) : .integers(value.int64Values.map(\.intValue))
        case .dictionary(let value):
            if value.keys.contains(where: { $0.base is String }) { content = .byString(Dictionary(uniqueKeysWithValues: value.map { ($0.base as! String, $1.doubleValue) })) } else {
                content = .byInteger(Dictionary(uniqueKeysWithValues: value.map { (Int(truncatingIfNeeded: MLFeatureValue.integer($0.base)!), $1.doubleValue) }))
            }
        case .multiArray(let value):
            content = switch value.dataType {
            case .double: .doubles(MLShapedArray(value))
            case .float32: .floats(MLShapedArray(value))
            case .float16: .halves(MLShapedArray(value))
            case .int32: .wholes(MLShapedArray(value))
            case .int8: .bytes(MLShapedArray(value))
            }
        case .image: return nil
        }
    }

    private var array: (any MLShapedArrayProtocol)? {
        switch content {
        case .doubles(let value): value
        case .floats(let value): value
        case .halves(let value): value
        case .wholes(let value): value
        case .bytes(let value): value
        default: nil
        }
    }
    public var type: MLFeatureType {
        switch content {
        case .undefined(let type): type
        case .integer: .int64
        case .float, .float16, .double: .double
        case .string: .string
        case .strings, .integers: .sequence
        case .byInteger, .byString: .dictionary
        default: .multiArray
        }
    }
    public var isUndefined: Bool { if case .undefined = content { true } else { false } }
    public var isShapedArray: Bool { array != nil }
    public var isScalar: Bool { type == .int64 || type == .double || type == .string }
    public var integerValue: Int? { if case .integer(let value) = content { value } else { nil } }
    public var floatValue: Float? { if case .float(let value) = content { value } else { nil } }
    public var float16Value: Float16? { if case .float16(let value) = content { value } else { nil } }
    public var doubleValue: Double? { if case .double(let value) = content { value } else { nil } }
    public var stringValue: String? { if case .string(let value) = content { value } else { nil } }
    public var stringArrayValue: [String]? { if case .strings(let value) = content { value } else { nil } }
    public var integerArrayValue: [Int]? { if case .integers(let value) = content { value } else { nil } }
    public var stringDictionaryValue: [String: Double]? { if case .byString(let value) = content { value } else { nil } }
    public var integerDictionaryValue: [Int: Double]? { if case .byInteger(let value) = content { value } else { nil } }
    public func shapedArrayValue<Scalar: MLShapedArrayScalar>(of type: Scalar.Type) -> MLShapedArray<Scalar>? { array as? MLShapedArray<Scalar> }
}
extension MLFeatureValue {
    public convenience init(_ value: MLSendableFeatureValue) {
        switch value.content {
        case .undefined(let type): self.init(undefined: type)
        case .integer(let value): self.init(int64: Int64(value))
        case .float(let value): self.init(double: Double(value))
        case .float16(let value): self.init(double: Double(value))
        case .double(let value): self.init(double: value)
        case .string(let value): self.init(string: value)
        case .strings(let value): self.init(sequence: MLSequence(strings: value))
        case .integers(let value): self.init(sequence: MLSequence(int64s: value.map { NSNumber(value: $0) }))
        case .byInteger(let value): self.init(.dictionary, .dictionary(Dictionary(uniqueKeysWithValues: value.map { (AnyHashable($0), NSNumber(value: $1)) })))
        case .byString(let value): self.init(.dictionary, .dictionary(Dictionary(uniqueKeysWithValues: value.map { (AnyHashable($0), NSNumber(value: $1)) })))
        case .doubles(let value): self.init(shapedArray: value)
        case .floats(let value): self.init(shapedArray: value)
        case .halves(let value): self.init(shapedArray: value)
        case .wholes(let value): self.init(shapedArray: value)
        case .bytes(let value): self.init(shapedArray: value)
        }
    }
}
