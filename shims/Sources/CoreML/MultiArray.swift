import CoreVideo
import Foundation

public enum MLMultiArrayDataType: Int, Sendable {
    case double = 65600, float32 = 65568, float16 = 65552, int32 = 131104, int8 = 131080
    public static var float64: MLMultiArrayDataType { .double }
    public static var float: MLMultiArrayDataType { .float32 }

    var scalar: any MLShapedArrayScalar.Type {
        switch self {
        case .double: Double.self
        case .float32: Float.self
        case .float16: Float16.self
        case .int32: Int32.self
        case .int8: Int8.self
        }
    }
    var size: Int { func size<S>(_ type: S.Type) -> Int { MemoryLayout<S>.stride }; return size(scalar) }
    var name: String {
        switch self {
        case .double: "Double"
        case .float32: "Float32"
        case .float16: "Float16"
        case .int32: "Int32"
        case .int8: "Int8"
        }
    }
}

/// How far apart neighbours are along each axis when rows follow each other without a gap.
func contiguousStrides(_ shape: [Int]) -> [Int] {
    var strides = shape, step = 1
    for axis in shape.indices.reversed() { strides[axis] = step; step *= shape[axis] }
    return strides
}

/// Calls `body` with the place in memory of every scalar, the last axis first.
func eachOffset(_ shape: [Int], _ strides: [Int], _ body: (Int) -> Void) {
    guard !shape.contains(0) else { return }
    var index = [Int](repeating: 0, count: shape.count), offset = 0
    while true {
        body(offset)
        var axis = shape.count - 1
        while axis >= 0 {
            index[axis] += 1
            offset += strides[axis]
            if index[axis] < shape[axis] { break }
            offset -= strides[axis] * shape[axis]
            index[axis] = 0
            axis -= 1
        }
        if axis < 0 { return }
    }
}

/// A grid of numbers in memory of its own, or in the app's.
open class MLMultiArray: NSObject, NSSecureCoding {
    public let dataType: MLMultiArrayDataType
    public let shape: [NSNumber]
    public let strides: [NSNumber]
    public let count: Int
    public let dataPointer: UnsafeMutableRawPointer
    public private(set) var pixelBuffer: CVPixelBuffer?
    let sizes: [Int]
    let steps: [Int]
    private let deallocator: ((UnsafeMutableRawPointer) -> Void)?

    /// How many scalars there are from the first to the last in memory.
    var extent: Int { count == 0 ? 0 : zip(sizes, steps).reduce(1) { $0 + ($1.0 - 1) * $1.1 } }

    private init(_ pointer: UnsafeMutableRawPointer, _ sizes: [Int], _ type: MLMultiArrayDataType, _ steps: [Int], _ deallocator: ((UnsafeMutableRawPointer) -> Void)?) {
        dataType = type
        self.sizes = sizes
        self.steps = steps
        shape = sizes.map { NSNumber(value: $0) }
        strides = steps.map { NSNumber(value: $0) }
        count = sizes.reduce(1, *)
        dataPointer = pointer
        self.deallocator = deallocator
    }
    private convenience init(sizes: [Int], type: MLMultiArrayDataType, steps: [Int]) {
        let size = max(1, zip(sizes, steps).reduce(1) { $0 + max(0, $1.0 - 1) * $1.1 }) * type.size
        let memory = UnsafeMutableRawPointer.allocate(byteCount: size, alignment: 64)
        memory.initializeMemory(as: UInt8.self, repeating: 0, count: size)
        self.init(memory, sizes, type, steps) { $0.deallocate() }
    }
    deinit { deallocator?(dataPointer) }

    public convenience init(shape: [NSNumber], dataType: MLMultiArrayDataType) throws {
        let sizes = shape.map(\.intValue)
        guard sizes.allSatisfy({ $0 >= 0 }) else { throw MLModelError(.generic, "The size of a MultiArray can’t be negative.") }
        // An Int has 32 bits here, so a product that is too big would stop the app.
        guard sizes.reduce(Double(dataType.size), { $0 * Double($1) }) < 2_000_000_000 else { throw MLModelError(.generic, "There isn’t enough memory for a MultiArray of this size.") }
        self.init(sizes: sizes, type: dataType, steps: contiguousStrides(sizes))
    }
    public convenience init(shape: [Int], dataType: MLMultiArrayDataType, strides: [Int]) {
        self.init(sizes: shape, type: dataType, steps: strides)
    }
    public convenience init(dataPointer: UnsafeMutableRawPointer, shape: [NSNumber], dataType: MLMultiArrayDataType, strides: [NSNumber], deallocator: ((UnsafeMutableRawPointer) -> Void)? = nil) throws {
        guard shape.count == strides.count else { throw MLModelError(.generic, "A MultiArray needs one stride for each axis.") }
        self.init(dataPointer, shape.map(\.intValue), dataType, strides.map(\.intValue), deallocator)
    }
    /// Shares the pixels of a buffer of half floats, one row of it for each step of the axis before the last.
    public convenience init(pixelBuffer: CVPixelBuffer, shape: [NSNumber]) {
        let sizes = shape.map(\.intValue), row = CVPixelBufferGetBytesPerRow(pixelBuffer) / 2
        var steps = sizes, step = row
        if !steps.isEmpty { steps[steps.count - 1] = 1 }
        for axis in sizes.indices.dropLast().reversed() { steps[axis] = step; step *= sizes[axis] }
        self.init(CVPixelBufferGetBaseAddress(pixelBuffer)!, sizes, .float16, steps, nil)
        self.pixelBuffer = pixelBuffer
    }
    public convenience init<C: Collection>(_ data: C) throws where C.Element: FixedWidthInteger {
        try self.init(shape: [NSNumber(value: data.count)], dataType: .int32)
        for (index, value) in data.enumerated() { dataPointer.storeBytes(of: Int32(clamping: value), toByteOffset: index * 4, as: Int32.self) }
    }
    public convenience init<C: Collection>(_ data: C) throws where C.Element == Double { try self.init(scalars: data) }
    public convenience init<C: Collection>(_ data: C) throws where C.Element == Float { try self.init(scalars: data) }
    public convenience init<C: Collection>(_ data: C) throws where C.Element == Float16 { try self.init(scalars: data) }
    private convenience init<C: Collection>(scalars: C) throws where C.Element: MLShapedArrayScalar {
        try self.init(shape: [NSNumber(value: scalars.count)], dataType: C.Element.multiArrayDataType)
        let target = dataPointer.assumingMemoryBound(to: C.Element.self)
        for (index, value) in scalars.enumerated() { target[index] = value }
    }
    public convenience init<A: MLShapedArrayProtocol>(_ shapedArray: A) {
        self.init(sizes: shapedArray.shape, type: A.Scalar.multiArrayDataType, steps: contiguousStrides(shapedArray.shape))
        let target = dataPointer.assumingMemoryBound(to: A.Scalar.self)
        for (index, value) in shapedArray.scalars.enumerated() { target[index] = value }
    }
    public convenience init(concatenating multiArrays: [MLMultiArray], axis: Int, dataType: MLMultiArrayDataType) {
        precondition(!multiArrays.isEmpty, "There is nothing to concatenate")
        let axis = axis < 0 ? axis + multiArrays[0].sizes.count : axis
        var sizes = multiArrays[0].sizes
        sizes[axis] = multiArrays.reduce(0) { $0 + $1.sizes[axis] }
        self.init(sizes: sizes, type: dataType, steps: contiguousStrides(sizes))
        var start = 0
        for one in multiArrays {
            precondition(one.sizes.count == sizes.count && sizes.indices.allSatisfy { $0 == axis || one.sizes[$0] == sizes[$0] }, "Only MultiArrays that are equal along the other axes can be concatenated")
            var values: [Double] = []
            eachOffset(one.sizes, one.steps) { values.append(one.load($0)) }
            var next = 0
            eachOffset(one.sizes, steps) { store(values[next], at: start * steps[axis] + $0); next += 1 }
            start += one.sizes[axis]
        }
    }
    public convenience init(byConcatenatingMultiArrays multiArrays: [MLMultiArray], alongAxis axis: Int, dataType: MLMultiArrayDataType) {
        self.init(concatenating: multiArrays, axis: axis, dataType: dataType)
    }

    func load(_ offset: Int) -> Double {
        func read<S: MLShapedArrayScalar>(_ type: S.Type) -> Double { dataPointer.assumingMemoryBound(to: type)[offset]._double }
        return read(dataType.scalar)
    }
    func store(_ value: Double, at offset: Int) {
        func write<S: MLShapedArrayScalar>(_ type: S.Type) { dataPointer.assumingMemoryBound(to: type)[offset] = S(_double: value) }
        write(dataType.scalar)
    }

    private func offset(_ position: Int) -> Int {
        precondition(position >= 0 && position < count, "Index \(position) is outside a MultiArray of \(count)")
        var left = position, offset = 0
        for axis in sizes.indices.reversed() {
            offset += left % sizes[axis] * steps[axis]
            left /= sizes[axis]
        }
        return offset
    }
    private func offset(_ key: [NSNumber]) -> Int {
        precondition(key.count == sizes.count, "A MultiArray of \(sizes.count) axes needs as many indices")
        return key.indices.reduce(0) { sum, axis in
            let index = key[axis].intValue
            precondition(index >= 0 && index < sizes[axis], "Index \(index) is outside axis \(axis) of a MultiArray")
            return sum + index * steps[axis]
        }
    }
    private func number(_ offset: Int) -> NSNumber {
        let value = load(offset)
        return dataType == .int32 || dataType == .int8 ? NSNumber(value: Int32(value)) : NSNumber(value: value)
    }
    public subscript(_ idx: Int) -> NSNumber {
        get { number(offset(idx)) }
        set { store(newValue.doubleValue, at: offset(idx)) }
    }
    public subscript(_ key: [NSNumber]) -> NSNumber {
        get { number(offset(key)) }
        set { store(newValue.doubleValue, at: offset(key)) }
    }

    public func transfer(to destinationMultiArray: MLMultiArray) {
        precondition(destinationMultiArray.sizes == sizes, "MultiArrays of two shapes")
        var values: [Double] = []
        eachOffset(sizes, steps) { values.append(load($0)) }
        var next = 0
        eachOffset(sizes, destinationMultiArray.steps) { destinationMultiArray.store(values[next], at: $0); next += 1 }
    }

    public func withUnsafeBytes<R>(_ body: (UnsafeRawBufferPointer) throws -> R) rethrows -> R {
        try body(UnsafeRawBufferPointer(start: dataPointer, count: extent * dataType.size))
    }
    public func withUnsafeMutableBytes<R>(_ body: (UnsafeMutableRawBufferPointer, [Int]) throws -> R) rethrows -> R {
        try body(UnsafeMutableRawBufferPointer(start: dataPointer, count: extent * dataType.size), steps)
    }
    public func withUnsafeBufferPointer<S: MLShapedArrayScalar, R>(ofType type: S.Type, _ body: (UnsafeBufferPointer<S>) throws -> R) rethrows -> R {
        precondition(type.multiArrayDataType == dataType, "This MultiArray has \(dataType.name) scalars")
        return try body(UnsafeBufferPointer(start: dataPointer.assumingMemoryBound(to: type), count: extent))
    }
    public func withUnsafeMutableBufferPointer<S: MLShapedArrayScalar, R>(ofType type: S.Type, _ body: (UnsafeMutableBufferPointer<S>, [Int]) throws -> R) rethrows -> R {
        precondition(type.multiArrayDataType == dataType, "This MultiArray has \(dataType.name) scalars")
        return try body(UnsafeMutableBufferPointer(start: dataPointer.assumingMemoryBound(to: type), count: extent), steps)
    }

    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? MLMultiArray, other.dataType == dataType, other.sizes == sizes else { return false }
        return other === self || (0..<count).allSatisfy { load(offset($0)) == other.load(other.offset($0)) }
    }
    open override var hash: Int { [dataType.rawValue, count].hashValue }
    open override var description: String {
        let start = (0..<min(count, 20)).map { "\(self[$0])" }.joined(separator: ",")
        return "\(dataType.name) \(sizes.map(String.init).joined(separator: " × ")) array\n[\(start)\(count > 20 ? ",…" : "")]"
    }

    public static var supportsSecureCoding: Bool { true }
    public func encode(with coder: NSCoder) {
        coder.encode(dataType.rawValue, forKey: "dataType")
        coder.encode(sizes.map(String.init).joined(separator: ","), forKey: "shape")
        var bytes = Data()
        eachOffset(sizes, steps) { bytes.append(contentsOf: UnsafeRawBufferPointer(start: dataPointer + $0 * dataType.size, count: dataType.size)) }
        coder.encode(bytes, forKey: "data")
    }
    public required convenience init?(coder: NSCoder) {
        guard let type = MLMultiArrayDataType(rawValue: coder.decodeInteger(forKey: "dataType")), let shape = coder.decodeObject(forKey: "shape") as? String,
              let bytes = coder.decodeObject(forKey: "data") as? Data else { return nil }
        let sizes = shape.split(separator: ",").compactMap { Int($0) }
        guard bytes.count == sizes.reduce(type.size, *) else { return nil }
        self.init(sizes: sizes, type: type, steps: contiguousStrides(sizes))
        bytes.withUnsafeBytes { source in if let base = source.baseAddress { dataPointer.copyMemory(from: base, byteCount: source.count) } }
    }
}

extension UnsafeMutableBufferPointer {
    /// The memory of a multi array, for as long as that is there.
    public init(_ multiArray: MLMultiArray) throws {
        guard multiArray.dataType.scalar == Element.self else { throw MLModelError(.generic, "This MultiArray has \(multiArray.dataType.name) scalars.") }
        self.init(start: multiArray.dataPointer.assumingMemoryBound(to: Element.self), count: multiArray.extent)
    }
}
extension UnsafeBufferPointer {
    public init(_ multiArray: MLMultiArray) throws { self.init(try UnsafeMutableBufferPointer(multiArray)) }
}
