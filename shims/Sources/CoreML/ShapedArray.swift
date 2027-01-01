import CoreVideo
import Foundation

/// A number a shaped array can hold.
public protocol MLShapedArrayScalar: Comparable, Sendable {
    static var multiArrayDataType: MLMultiArrayDataType { get }
    var _double: Double { get }
    init(_double: Double)
}
extension Double: MLShapedArrayScalar {
    public static var multiArrayDataType: MLMultiArrayDataType { .double }
    public var _double: Double { self }
    public init(_double value: Double) { self = value }
}
extension Float: MLShapedArrayScalar {
    public static var multiArrayDataType: MLMultiArrayDataType { .float32 }
    public var _double: Double { Double(self) }
    public init(_double value: Double) { self = Float(value) }
}
extension Float16: MLShapedArrayScalar {
    public static var multiArrayDataType: MLMultiArrayDataType { .float16 }
    public var _double: Double { Double(self) }
    public init(_double value: Double) { self = Float16(value) }
}
extension Int32: MLShapedArrayScalar {
    public static var multiArrayDataType: MLMultiArrayDataType { .int32 }
    public var _double: Double { Double(self) }
    public init(_double value: Double) { self = whole(value) }
}
extension Int8: MLShapedArrayScalar {
    public static var multiArrayDataType: MLMultiArrayDataType { .int8 }
    public var _double: Double { Double(self) }
    public init(_double value: Double) { self = whole(value) }
}

/// The part before the point, or the nearest number that fits.
func whole<I: FixedWidthInteger>(_ value: Double) -> I {
    value.isNaN ? 0 : value <= Double(I.min) ? .min : value >= Double(I.max) ? .max : I(value)
}

public enum MLShapedArrayBufferLayout: Sendable {
    case firstMajorContiguous, lastMajorContiguous
    case strides([Int])

    func strides(_ shape: [Int]) -> [Int] {
        switch self {
        case .firstMajorContiguous: contiguousStrides(shape)
        case .lastMajorContiguous: contiguousStrides(shape.reversed()).reversed()
        case .strides(let strides): strides
        }
    }
}

public protocol MLShapedArrayRangeExpression {
    func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int>
}
extension Int: MLShapedArrayRangeExpression { public func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int> { self..<self + 1 } }
extension Range: MLShapedArrayRangeExpression where Bound == Int { public func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int> { self } }
extension ClosedRange: MLShapedArrayRangeExpression where Bound == Int { public func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int> { lowerBound..<upperBound + 1 } }
extension PartialRangeFrom: MLShapedArrayRangeExpression where Bound == Int { public func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int> { lowerBound..<range.upperBound } }
extension PartialRangeUpTo: MLShapedArrayRangeExpression where Bound == Int { public func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int> { range.lowerBound..<upperBound } }
extension PartialRangeThrough: MLShapedArrayRangeExpression where Bound == Int { public func relative(toShapedArrayAxis range: Range<Int>) -> Range<Int> { range.lowerBound..<upperBound + 1 } }

/// The scalars of a shaped array and where they are among each other.
public struct _MLLayout<Scalar: MLShapedArrayScalar>: Sendable {
    var memory: [Scalar]
    var shape: [Int]
    var strides: [Int]

    init(_ scalars: [Scalar], _ shape: [Int]) {
        precondition(scalars.count == shape.reduce(1, *), "\(scalars.count) scalars don’t fill the shape \(shape)")
        (memory, self.shape, strides) = (scalars, shape, contiguousStrides(shape))
    }
    init(memory: [Scalar], shape: [Int], strides: [Int]) { (self.memory, self.shape, self.strides) = (memory, shape, strides) }

    var isContiguous: Bool { strides == contiguousStrides(shape) }
    var scalars: [Scalar] {
        if isContiguous { return memory }
        var scalars: [Scalar] = []
        eachOffset(shape, strides) { scalars.append(memory[$0]) }
        return scalars
    }
    func laid(out strides: [Int]) -> _MLLayout {
        let size = shape.contains(0) ? 0 : zip(shape, strides).reduce(1) { $0 + ($1.0 - 1) * $1.1 }
        var memory = [Scalar](repeating: Scalar(_double: 0), count: size), next = 0
        let scalars = scalars
        eachOffset(shape, strides) { memory[$0] = scalars[next]; next += 1 }
        return _MLLayout(memory: memory, shape: shape, strides: strides)
    }
    func offset(_ indices: [Int]) -> Int {
        precondition(indices.count <= shape.count, "A shaped array of \(shape.count) axes can’t take \(indices.count) indices")
        return zip(indices.indices, indices).reduce(0) { sum, one in
            precondition(one.1 >= 0 && one.1 < shape[one.0], "Index \(one.1) is outside axis \(one.0) of a shaped array")
            return sum + one.1 * strides[one.0]
        }
    }
    /// What is at the first few indices.
    subscript(_ indices: [Int]) -> _MLLayout {
        get {
            let start = offset(indices), shape = Array(shape.dropFirst(indices.count))
            var part: [Scalar] = []
            eachOffset(shape, Array(strides.dropFirst(indices.count))) { part.append(memory[start + $0]) }
            return _MLLayout(part, shape)
        }
        set {
            let start = offset(indices), shape = Array(shape.dropFirst(indices.count)), scalars = newValue.scalars
            precondition(newValue.shape == shape, "A part of the shape \(shape) can’t be replaced by one of \(newValue.shape)")
            var next = 0
            eachOffset(shape, Array(strides.dropFirst(indices.count))) { memory[start + $0] = scalars[next]; next += 1 }
        }
    }
    subscript(_ ranges: [Range<Int>]) -> _MLLayout {
        get {
            let start = offset(ranges.map(\.lowerBound)), shape = ranges.map(\.count) + shape.dropFirst(ranges.count)
            var part: [Scalar] = []
            eachOffset(shape, strides) { part.append(memory[start + $0]) }
            return _MLLayout(part, shape)
        }
        set {
            let start = offset(ranges.map(\.lowerBound)), shape = ranges.map(\.count) + shape.dropFirst(ranges.count), scalars = newValue.scalars
            precondition(scalars.count == shape.reduce(1, *), "A part of the shape \(shape) can’t be replaced by one of \(newValue.shape)")
            var next = 0
            eachOffset(shape, strides) { memory[start + $0] = scalars[next]; next += 1 }
        }
    }
    func reshaped(_ shape: [Int]) -> _MLLayout { _MLLayout(scalars, shape) }
    func transposed(_ axes: [Int]) -> _MLLayout {
        precondition(axes.sorted() == Array(shape.indices), "\(axes) doesn’t name each axis once")
        return _MLLayout(_MLLayout(memory: memory, shape: axes.map { shape[$0] }, strides: axes.map { strides[$0] }).scalars, axes.map { shape[$0] })
    }
}

/// What a shaped array and a part of one have in common.
public protocol MLShapedArrayProtocol<Scalar>: ExpressibleByArrayLiteral, MutableCollection, RandomAccessCollection where Index == Int {
    associatedtype Scalar: MLShapedArrayScalar
    var _layout: _MLLayout<Scalar> { get set }
    init(_layout: _MLLayout<Scalar>)
}

extension MLShapedArrayProtocol {
    public var shape: [Int] { _layout.shape }
    public var strides: [Int] { _layout.strides }
    public var scalarCount: Int { shape.reduce(1, *) }
    public var isScalar: Bool { shape.isEmpty }
    public var scalar: Scalar? {
        get { isScalar ? _layout.memory[0] : nil }
        set {
            precondition(isScalar && newValue != nil, "Only a shaped array without axes has one scalar")
            _layout.memory[0] = newValue!
        }
    }
    public var scalars: [Scalar] {
        get { _layout.scalars }
        set { _layout = _MLLayout(newValue, shape) }
    }

    public init(scalar: Scalar) { self.init(_layout: _MLLayout([scalar], [])) }
    public init<S: Sequence>(scalars: S, shape: [Int]) where S.Element == Scalar { self.init(_layout: _MLLayout(Array(scalars), shape)) }
    public init(repeating value: Scalar, shape: [Int]) { self.init(_layout: _MLLayout(Array(repeating: value, count: shape.reduce(1, *)), shape)) }
    public init(randomScalarsIn range: Range<Scalar>, shape: [Int]) {
        let low = range.lowerBound._double, high = range.upperBound._double
        self.init(scalars: (0..<shape.reduce(1, *)).map { _ in
            // A sum or a cast can round up to the end of the range, which isn't part of it.
            let scalar = Scalar(_double: Double.random(in: low..<high))
            return range.contains(scalar) ? scalar : range.lowerBound
        }, shape: shape)
    }
    public init(identityMatrixOfSize size: Int) {
        self.init(scalars: (0..<size * size).map { Scalar(_double: $0 / size == $0 % size ? 1 : 0) }, shape: [size, size])
    }
    /// Takes the scalars of a multi array of the same type.
    public init(_ multiArray: MLMultiArray) {
        precondition(multiArray.dataType == Scalar.multiArrayDataType, "This MultiArray has \(multiArray.dataType.name) scalars. Convert it with init(converting:)")
        self.init(converting: multiArray)
    }
    public init(converting multiArray: MLMultiArray) {
        var scalars: [Scalar] = []
        scalars.reserveCapacity(multiArray.count)
        if multiArray.dataType == Scalar.multiArrayDataType {
            let source = multiArray.dataPointer.assumingMemoryBound(to: Scalar.self)
            eachOffset(multiArray.sizes, multiArray.steps) { scalars.append(source[$0]) }
        } else {
            eachOffset(multiArray.sizes, multiArray.steps) { scalars.append(Scalar(_double: multiArray.load($0))) }
        }
        self.init(_layout: _MLLayout(scalars, multiArray.sizes))
    }
    public init<S: Sequence>(concatenating shapedArrays: S, alongAxis: Int) where S.Element: MLShapedArrayProtocol, S.Element.Scalar == Scalar {
        let parts = shapedArrays.map { MLMultiArray($0) }
        self.init(converting: MLMultiArray(concatenating: parts, axis: alongAxis, dataType: Scalar.multiArrayDataType))
    }
    public init(data: Data, shape: [Int]) { self.init(data: data, shape: shape, strides: contiguousStrides(shape)) }
    public init(data: Data, shape: [Int], strides: [Int]) {
        let count = data.count / MemoryLayout<Scalar>.stride
        let memory = [Scalar](unsafeUninitializedCapacity: count) { target, filled in
            data.withUnsafeBytes { UnsafeMutableRawBufferPointer(target).copyMemory(from: UnsafeRawBufferPointer(rebasing: $0.prefix(count * MemoryLayout<Scalar>.stride))) }
            filled = count
        }
        self.init(_layout: _MLLayout(memory: memory, shape: shape, strides: strides))
        precondition(_layout.isContiguous ? count == scalarCount : true, "The data doesn’t fill the shape \(shape)")
    }
    public init(bytesNoCopy bytes: UnsafeRawPointer, shape: [Int], deallocator: Data.Deallocator) {
        self.init(bytesNoCopy: bytes, shape: shape, strides: contiguousStrides(shape), deallocator: deallocator)
    }
    public init(bytesNoCopy bytes: UnsafeRawPointer, shape: [Int], strides: [Int], deallocator: Data.Deallocator) {
        let size = shape.contains(0) ? 0 : zip(shape, strides).reduce(1) { $0 + ($1.0 - 1) * $1.1 }
        self.init(data: Data(bytesNoCopy: UnsafeMutableRawPointer(mutating: bytes), count: size * MemoryLayout<Scalar>.stride, deallocator: deallocator), shape: shape, strides: strides)
    }
    public init(mutating pixelBuffer: CVPixelBuffer, shape: [Int]) { self.init(converting: MLMultiArray(pixelBuffer: pixelBuffer, shape: shape.map { NSNumber(value: $0) })) }
    public init(unsafeUninitializedShape shape: [Int], initializingWith initializer: (inout UnsafeMutableBufferPointer<Scalar>, [Int]) throws -> Void) rethrows {
        self.init(repeating: Scalar(_double: 0), shape: shape)
        let strides = strides
        try _layout.memory.withUnsafeMutableBufferPointer { try initializer(&$0, strides) }
    }
    public init(arrayLiteral elements: MLShapedArraySlice<Scalar>...) {
        precondition(elements.allSatisfy { $0.shape == elements[0].shape }, "The parts of a shaped array need one shape")
        self.init(scalars: elements.flatMap(\.scalars), shape: [elements.count] + (elements.first?.shape ?? []))
    }

    public var startIndex: Int { 0 }
    public var endIndex: Int { shape.first ?? 0 }
    public subscript(position: Int) -> MLShapedArraySlice<Scalar> {
        get { MLShapedArraySlice(_layout: _layout[[position]]) }
        set { _layout[[position]] = newValue._layout }
    }
    public subscript<C: Collection>(indices: C) -> MLShapedArraySlice<Scalar> where C.Element == Int {
        get { MLShapedArraySlice(_layout: _layout[Array(indices)]) }
        set { _layout[Array(indices)] = newValue._layout }
    }
    public subscript(indices: Int...) -> MLShapedArraySlice<Scalar> {
        get { self[indices] }
        set { self[indices] = newValue }
    }
    public subscript<C: Collection>(scalarAt indices: C) -> Scalar where C.Element == Int {
        get {
            precondition(indices.count == shape.count, "A scalar has one index for each axis")
            return _layout.memory[_layout.offset(Array(indices))]
        }
        set {
            precondition(indices.count == shape.count, "A scalar has one index for each axis")
            _layout.memory[_layout.offset(Array(indices))] = newValue
        }
    }
    public subscript(scalarAt indices: Int...) -> Scalar {
        get { self[scalarAt: indices] }
        set { self[scalarAt: indices] = newValue }
    }
    @_disfavoredOverload
    public subscript(ranges: any MLShapedArrayRangeExpression...) -> MLShapedArraySlice<Scalar> {
        get { MLShapedArraySlice(_layout: _layout[_ranges(ranges)]) }
        set { _layout[_ranges(ranges)] = newValue._layout }
    }
    private func _ranges(_ ranges: [any MLShapedArrayRangeExpression]) -> [Range<Int>] {
        zip(ranges, shape).map { range, size in range.relative(toShapedArrayAxis: 0..<size) }
    }

    public mutating func fill(with value: Scalar) { _layout.memory = Array(repeating: value, count: _layout.memory.count) }
    public func withUnsafeShapedBufferPointer<R>(_ body: (UnsafeBufferPointer<Scalar>, [Int], [Int]) throws -> R) rethrows -> R {
        try _layout.memory.withUnsafeBufferPointer { try body($0, shape, strides) }
    }
    public mutating func withUnsafeMutableShapedBufferPointer<R>(_ body: (inout UnsafeMutableBufferPointer<Scalar>, [Int], [Int]) throws -> R) rethrows -> R {
        let shape = shape, strides = strides
        return try _layout.memory.withUnsafeMutableBufferPointer { try body(&$0, shape, strides) }
    }
    public mutating func withUnsafeMutableShapedBufferPointer<R>(using bufferLayout: MLShapedArrayBufferLayout, _ body: (inout UnsafeMutableBufferPointer<Scalar>, [Int], [Int]) throws -> R) rethrows -> R {
        self = changingLayout(to: bufferLayout)
        return try withUnsafeMutableShapedBufferPointer(body)
    }
    public func withPixelBufferIfAvailable<R>(_ body: (CVPixelBuffer) throws -> R) rethrows -> R? { nil }
    public mutating func withMutablePixelBufferIfAvailable<R>(_ body: (CVPixelBuffer) throws -> R) rethrows -> R? { nil }

    public func changingLayout(to bufferLayout: MLShapedArrayBufferLayout) -> Self {
        let wanted = bufferLayout.strides(shape)
        return wanted == strides ? self : Self(_layout: _layout.laid(out: wanted))
    }
    public func reshaped(to newShape: [Int]) -> Self { Self(_layout: _layout.reshaped(newShape)) }
    public func expandingShape(at axis: Int) -> Self {
        var shape = shape
        shape.insert(1, at: axis < 0 ? axis + shape.count + 1 : axis)
        return reshaped(to: shape)
    }
    public func squeezingShape() -> Self { reshaped(to: shape.filter { $0 != 1 }) }
    public func transposed() -> Self { transposed(permutation: shape.indices.reversed()) }
    public func transposed(permutation axes: [Int]) -> Self { Self(_layout: _layout.transposed(axes)) }

    public static func == (a: Self, b: Self) -> Bool { a.shape == b.shape && a.scalars == b.scalars }
    public var description: String { "\(Scalar.multiArrayDataType.name) \(shape.map(String.init).joined(separator: " × ")) \(scalars.prefix(20).map { "\($0)" })" }
    fileprivate func write(to encoder: any Encoder) throws {
        var container = encoder.container(keyedBy: Key.self)
        try container.encode(shape, forKey: .shape)
        try container.encode(scalars.withUnsafeBytes { Data($0) }, forKey: .data)
    }
    fileprivate init(reading decoder: any Decoder) throws {
        let container = try decoder.container(keyedBy: Key.self), shape = try container.decode([Int].self, forKey: .shape), data = try container.decode(Data.self, forKey: .data)
        guard data.count == shape.reduce(MemoryLayout<Scalar>.stride, *) else { throw DecodingError.dataCorruptedError(forKey: .data, in: container, debugDescription: "The data doesn’t fill the shape \(shape)") }
        self.init(data: data, shape: shape)
    }
}
private enum Key: CodingKey { case shape, data }

public struct MLShapedArray<Scalar: MLShapedArrayScalar>: MLShapedArrayProtocol, Equatable, Codable, Sendable, CustomStringConvertible {
    public var _layout: _MLLayout<Scalar>
    public init(_layout: _MLLayout<Scalar>) { self._layout = _layout }
    public init(from decoder: any Decoder) throws { try self.init(reading: decoder) }
    public func encode(to encoder: any Encoder) throws { try write(to: encoder) }
}

public struct MLShapedArraySlice<Scalar: MLShapedArrayScalar>: MLShapedArrayProtocol, Equatable, Codable, Sendable, CustomStringConvertible {
    public var _layout: _MLLayout<Scalar>
    public init(_layout: _MLLayout<Scalar>) { self._layout = _layout }
    public init(from decoder: any Decoder) throws { try self.init(reading: decoder) }
    public func encode(to encoder: any Encoder) throws { try write(to: encoder) }
}
