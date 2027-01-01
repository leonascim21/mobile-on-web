import Foundation

/// A number a tensor can hold.
public protocol MLTensorScalar: Sendable {
    var _double: Double { get }
    init(_double: Double)
}
extension Float: MLTensorScalar {}
extension Float16: MLTensorScalar {}
extension Int32: MLTensorScalar {}
extension Int8: MLTensorScalar {}
extension Int16: MLTensorScalar { public var _double: Double { Double(self) }; public init(_double value: Double) { self = whole(value) } }
extension UInt8: MLTensorScalar { public var _double: Double { Double(self) }; public init(_double value: Double) { self = whole(value) } }
extension UInt16: MLTensorScalar { public var _double: Double { Double(self) }; public init(_double value: Double) { self = whole(value) } }
extension UInt32: MLTensorScalar { public var _double: Double { Double(self) }; public init(_double value: Double) { self = whole(value) } }
extension Bool: MLTensorScalar { public var _double: Double { self ? 1 : 0 }; public init(_double value: Double) { self = value != 0 } }

public struct _MLTensorRange: MLTensorRangeExpression {
    enum Kind { case all, newAxis, squeeze, index(Int), slice(from: Int?, to: Int?, step: Int) }
    let kind: Kind
    public var _range: _MLTensorRange { self }
}
public protocol MLTensorRangeExpression: Sendable { var _range: _MLTensorRange { get } }
extension MLTensorRangeExpression where Self == _MLTensorRange {
    public static var newAxis: _MLTensorRange { .init(kind: .newAxis) }
    public static var squeezeAxis: _MLTensorRange { .init(kind: .squeeze) }
    public static var fillAll: _MLTensorRange { .init(kind: .all) }
    public static func index(_ index: Int) -> _MLTensorRange { .init(kind: .index(index)) }
    public static func range(_ range: Range<Int>, stride: Int = 1) -> _MLTensorRange { .init(kind: .slice(from: range.lowerBound, to: range.upperBound, step: stride)) }
    public static func closedRange(_ range: ClosedRange<Int>, stride: Int = 1) -> _MLTensorRange { .init(kind: .slice(from: range.lowerBound, to: after(range.upperBound), step: stride)) }
    public static func partialRangeFrom(_ range: PartialRangeFrom<Int>, stride: Int = 1) -> _MLTensorRange { .init(kind: .slice(from: range.lowerBound, to: nil, step: stride)) }
    public static func partialRangeUpTo(_ range: PartialRangeUpTo<Int>, stride: Int = 1) -> _MLTensorRange { .init(kind: .slice(from: nil, to: range.upperBound, step: stride)) }
    public static func partialRangeUpTo(_ range: PartialRangeThrough<Int>, stride: Int = 1) -> _MLTensorRange { .init(kind: .slice(from: nil, to: after(range.upperBound), step: stride)) }
    /// The end of a range up to and including the last one is the end of the axis.
    private static func after(_ last: Int) -> Int? { last == -1 ? nil : last + 1 }
}
extension Int: MLTensorRangeExpression { public var _range: _MLTensorRange { .index(self) } }
extension Range: MLTensorRangeExpression where Bound == Int { public var _range: _MLTensorRange { .range(self) } }
extension ClosedRange: MLTensorRangeExpression where Bound == Int { public var _range: _MLTensorRange { .closedRange(self) } }
extension PartialRangeFrom: MLTensorRangeExpression where Bound == Int { public var _range: _MLTensorRange { .partialRangeFrom(self) } }
extension PartialRangeUpTo: MLTensorRangeExpression where Bound == Int { public var _range: _MLTensorRange { .partialRangeUpTo(self) } }
extension PartialRangeThrough: MLTensorRangeExpression where Bound == Int { public var _range: _MLTensorRange { .partialRangeUpTo(self) } }

/// A grid of numbers to calculate with. The results are worked out at once, on the processor.
public struct MLTensor: Sendable, CustomStringConvertible, ExpressibleByFloatLiteral, ExpressibleByIntegerLiteral, ExpressibleByBooleanLiteral, ExpressibleByArrayLiteral {
    public let shape: [Int]
    public let scalarType: any MLTensorScalar.Type
    /// Every scalar as a `Double`, which holds each of the types exactly.
    let values: [Double]

    public var rank: Int { shape.count }
    public var isScalar: Bool { shape.isEmpty }
    public var scalarCount: Int { values.count }
    public var description: String { "MLTensor(\(scalarType), \(shape), \(values.prefix(20)))" }

    public enum PaddingMode: Hashable, Sendable { case constant(Float), reflection, symmetric }
    public enum ResizeMethod: Hashable, Sendable { case nearestNeighbor, bilinear(alignCorners: Bool = false) }

    init(_ values: [Double], _ shape: [Int], _ type: any MLTensorScalar.Type) {
        precondition(values.count == shape.reduce(1, *), "\(values.count) scalars don’t fill the shape \(shape)")
        self.shape = shape
        scalarType = type
        func stored<S: MLTensorScalar>(_ type: S.Type) -> [Double] { values.map { S(_double: $0)._double } }
        self.values = stored(type)
    }

    // MARK: Making tensors

    public init(_ scalars: some Collection<Float>) { self.init(scalars.map(Double.init), [scalars.count], Float.self) }
    public init<Scalar: MLTensorScalar>(_ scalars: some Collection<Scalar>, scalarType: Scalar.Type = Scalar.self) { self.init(scalars.map(\._double), [scalars.count], Scalar.self) }
    public init(shape: [Int], scalars: some Collection<Float>) { self.init(scalars.map(Double.init), shape, Float.self) }
    public init<Scalar: MLTensorScalar>(shape: [Int], scalars: some Collection<Scalar>, scalarType: Scalar.Type = Scalar.self) { self.init(scalars.map(\._double), shape, Scalar.self) }
    public init(shape: [Int], data: Data, scalarType: any MLTensorScalar.Type) {
        func read<S: MLTensorScalar>(_ type: S.Type) -> [Double] {
            data.withUnsafeBytes { bytes in stride(from: 0, to: bytes.count - MemoryLayout<S>.stride + 1, by: MemoryLayout<S>.stride).map { bytes.loadUnaligned(fromByteOffset: $0, as: UnsafeScalar<S>.self).value._double } }
        }
        self.init(read(scalarType), shape, scalarType)
    }
    private struct UnsafeScalar<S: MLTensorScalar> { let value: S }
    public init(bytesNoCopy bytes: UnsafeRawBufferPointer, shape: [Int], scalarType: any MLTensorScalar.Type, deallocator: Data.Deallocator) {
        self.init(shape: shape, data: Data(bytesNoCopy: UnsafeMutableRawPointer(mutating: bytes.baseAddress!), count: bytes.count, deallocator: deallocator), scalarType: scalarType)
    }
    public init(unsafeUninitializedShape shape: [Int], scalarType: any MLTensorScalar.Type, initializingWith initializer: (UnsafeMutableRawBufferPointer) throws -> Void) rethrows {
        func size<S>(_ type: S.Type) -> Int { MemoryLayout<S>.stride }
        var data = Data(count: shape.reduce(size(scalarType), *))
        try data.withUnsafeMutableBytes { try initializer($0) }
        self.init(shape: shape, data: data, scalarType: scalarType)
    }
    public init<Scalar: MLTensorScalar & MLShapedArrayScalar>(_ shapedArray: MLShapedArray<Scalar>) { self.init(shapedArray.scalars.map { ($0 as any MLShapedArrayScalar)._double }, shapedArray.shape, Scalar.self) }
    public init(repeating repeatedValue: Float, shape: [Int]) { self.init(repeating: repeatedValue, shape: shape, scalarType: Float.self) }
    public init<Scalar: MLTensorScalar>(repeating repeatedValue: Scalar, shape: [Int], scalarType: Scalar.Type = Scalar.self) {
        self.init(Array(repeating: repeatedValue._double, count: shape.reduce(1, *)), shape, Scalar.self)
    }
    public init<Scalar: MLTensorScalar>(zeros shape: [Int], scalarType: Scalar.Type = Float.self) { self.init(repeating: Scalar(_double: 0), shape: shape) }
    public init<Scalar: MLTensorScalar>(ones shape: [Int], scalarType: Scalar.Type = Float.self) { self.init(repeating: Scalar(_double: 1), shape: shape) }
    public init(linearSpaceFrom start: Float, through end: Float, count: Int) { self.init(linearSpaceFrom: start, through: end, count: count, scalarType: Float.self) }
    public init<Scalar: MLTensorScalar>(linearSpaceFrom start: Scalar, through end: Scalar, count: Int, scalarType: Scalar.Type = Scalar.self) {
        let step = count > 1 ? (end._double - start._double) / Double(count - 1) : 0
        self.init((0..<count).map { start._double + Double($0) * step }, [count], Scalar.self)
    }
    public init(rangeFrom start: Float, to end: Float, by stride: Float.Stride) { self.init(rangeFrom: start, to: end, by: stride, scalarType: Float.self) }
    public init<Scalar: MLTensorScalar & Strideable>(rangeFrom start: Scalar, to end: Scalar, by stride: Scalar.Stride, scalarType: Scalar.Type = Scalar.self) {
        self.init(Array(Swift.stride(from: start, to: end, by: stride)))
    }
    public init<Scalar: MLTensorScalar>(randomNormal shape: [Int], mean: Scalar = Scalar(_double: 0), standardDeviation: Scalar = Scalar(_double: 1), seed: UInt64? = nil, scalarType: Scalar.Type = Float.self) {
        var random = Seeded(seed)
        self.init((0..<shape.reduce(1, *)).map { _ in
            let far = (-2 * Foundation.log(1 - Double.random(in: 0..<1, using: &random))).squareRoot()
            return mean._double + standardDeviation._double * far * Foundation.cos(2 * .pi * Double.random(in: 0..<1, using: &random))
        }, shape, Scalar.self)
    }
    public init<Scalar: MLTensorScalar & BinaryFloatingPoint>(randomUniform shape: [Int], in bounds: ClosedRange<Scalar> = 0...1, seed: UInt64? = nil, scalarType: Scalar.Type = Float.self) {
        var random = Seeded(seed)
        self.init((0..<shape.reduce(1, *)).map { _ in Double.random(in: bounds.lowerBound._double...bounds.upperBound._double, using: &random) }, shape, Scalar.self)
    }
    public init<Scalar: MLTensorScalar & FixedWidthInteger>(randomUniform shape: [Int], in bounds: ClosedRange<Scalar> = 0...1, seed: UInt64? = nil, scalarType: Scalar.Type = Scalar.self) {
        var random = Seeded(seed)
        self.init((0..<shape.reduce(1, *)).map { _ in Scalar.random(in: bounds, using: &random)._double }, shape, Scalar.self)
    }
    /// The same numbers for the same seed.
    private struct Seeded: RandomNumberGenerator {
        var state: UInt64
        init(_ seed: UInt64?) { state = seed ?? .random(in: 0 ... .max) }
        mutating func next() -> UInt64 {
            state &+= 0x9E37_79B9_7F4A_7C15
            var z = state
            z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
            z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
            return z ^ (z >> 31)
        }
    }
    public init(concatenating tensors: some Collection<MLTensor>, alongAxis axis: Int = 0) {
        let parts = Array(tensors)
        precondition(!parts.isEmpty, "There is nothing to concatenate")
        let axis = parts[0].axis(axis)
        precondition(parts.allSatisfy { $0.rank == parts[0].rank }, "Only tensors with as many axes can be concatenated")
        // Along the first axis the scalars follow each other, so the wanted one is moved there and back.
        let moved = parts.map { $0.moving(axis, to: 0) }
        self = MLTensor(moved.flatMap(\.values), [moved.reduce(0) { $0 + $1.shape[0] }] + moved[0].shape.dropFirst(), parts.map(\.scalarType).reduce(parts[0].scalarType, wider)).moving(0, to: axis)
    }
    public init(stacking tensors: some Collection<MLTensor>, alongAxis axis: Int = 0) {
        let at = axis < 0 ? axis + (tensors.first?.rank ?? 0) + 1 : axis
        self.init(concatenating: tensors.map { $0.expandingShape(at: at) }, alongAxis: at)
    }
    public init(_ elements: some Collection<MLTensor>, alongAxis axis: Int = 0) { self.init(stacking: elements, alongAxis: axis) }
    public init(floatLiteral value: Float) { self.init([Double(value)], [], Float.self) }
    public init(integerLiteral value: Int32) { self.init([Double(value)], [], Int32.self) }
    public init(booleanLiteral value: Bool) { self.init([value ? 1 : 0], [], Bool.self) }
    public init(arrayLiteral elements: MLTensor...) { self.init(stacking: elements) }

    public func shapedArray<Scalar: MLShapedArrayScalar & MLTensorScalar>(of scalarType: Scalar.Type) async -> MLShapedArray<Scalar> {
        precondition(scalarType == self.scalarType, "This tensor has \(self.scalarType) scalars. Convert it with cast(to:)")
        return MLShapedArray(scalars: values.map { Scalar(_double: $0) }, shape: shape)
    }

    // MARK: Shape

    func axis(_ axis: Int) -> Int {
        let real = axis < 0 ? axis + rank : axis
        precondition(real >= 0 && real < Swift.max(rank, 1), "A tensor of \(rank) axes has no axis \(axis)")
        return real
    }
    private func moving(_ from: Int, to: Int) -> MLTensor {
        var order = Array(shape.indices)
        order.insert(order.remove(at: from), at: to)
        return permuted(order)
    }
    private func permuted(_ order: [Int]) -> MLTensor {
        precondition(order.sorted() == Array(shape.indices), "\(order) doesn’t name each axis once")
        let strides = contiguousStrides(shape), sizes = order.map { shape[$0] }
        var moved: [Double] = []
        moved.reserveCapacity(values.count)
        eachOffset(sizes, order.map { strides[$0] }) { moved.append(values[$0]) }
        return MLTensor(moved, sizes, scalarType)
    }
    public func reshaped(to newShape: [Int]) -> MLTensor {
        var shape = newShape
        if let open = shape.firstIndex(of: -1) { shape[open] = 1; shape[open] = scalarCount / Swift.max(shape.reduce(1, *), 1) }
        return MLTensor(values, shape, scalarType)
    }
    public func flattened() -> MLTensor { reshaped(to: [scalarCount]) }
    public func expandingShape(at axes: Int...) -> MLTensor {
        var sizes = shape
        for axis in axes.map({ $0 < 0 ? $0 + rank + axes.count : $0 }).sorted() { sizes.insert(1, at: axis) }
        return reshaped(to: sizes)
    }
    public func squeezingShape() -> MLTensor { reshaped(to: shape.filter { $0 != 1 }) }
    public func squeezingShape(at axes: Int...) -> MLTensor {
        let gone = axes.map(axis)
        precondition(gone.allSatisfy { shape[$0] == 1 }, "Only an axis of size 1 can be squeezed")
        return reshaped(to: shape.indices.filter { !gone.contains($0) }.map { shape[$0] })
    }
    public func transposed() -> MLTensor { permuted(shape.indices.reversed()) }
    public func transposed(permutation: Int...) -> MLTensor { permuted(permutation.map(axis)) }
    public func concatenated(with other: MLTensor, alongAxis axis: Int = 0) -> MLTensor { MLTensor(concatenating: [self, other], alongAxis: axis) }
    /// The parts at these places of an axis.
    private func picking(_ places: [Int], along axis: Int) -> MLTensor {
        let first = moving(axis, to: 0), size = Swift.max(first.shape.dropFirst().reduce(1, *), 0)
        let picked = places.flatMap { place in
            precondition(place >= 0 && place < shape[axis], "Index \(place) is outside axis \(axis) of a tensor")
            return first.values[place * size..<(place + 1) * size]
        }
        return MLTensor(picked, [places.count] + first.shape.dropFirst(), scalarType).moving(0, to: axis)
    }
    public func split(sizes: [Int], alongAxis axis: Int = 0) -> [MLTensor] {
        let axis = self.axis(axis)
        precondition(sizes.reduce(0, +) == shape[axis], "The parts \(sizes) don’t add up to axis \(axis)")
        var start = 0
        return sizes.map { size in defer { start += size }; return picking(Array(start..<start + size), along: axis) }
    }
    public func split(count: Int, alongAxis axis: Int = 0) -> [MLTensor] { split(sizes: Array(repeating: shape[self.axis(axis)] / count, count: count), alongAxis: axis) }
    public func unstacked(alongAxis axis: Int = 0) -> [MLTensor] {
        let axis = self.axis(axis)
        return (0..<shape[axis]).map { picking([$0], along: axis).squeezingShape(at: axis) }
    }
    public func reversed(alongAxes axes: Int...) -> MLTensor { axes.map(axis).reduce(self) { $0.picking((0..<$0.shape[$1]).reversed(), along: $1) } }
    public func tiled(multiples: [Int]) -> MLTensor {
        precondition(multiples.count == rank, "tiled(multiples:) needs a number for each axis")
        return multiples.enumerated().reduce(self) { one, axis in one.picking((0..<axis.element * one.shape[axis.offset]).map { $0 % one.shape[axis.offset] }, along: axis.offset) }
    }
    public func padded(forSizes sizes: [(before: Int, after: Int)], with value: Float) -> MLTensor { padded(forSizes: sizes, mode: .constant(value)) }
    public func padded(forSizes sizes: [(before: Int, after: Int)], mode: PaddingMode) -> MLTensor {
        precondition(sizes.count == rank, "padded(forSizes:) needs a size for each axis")
        return sizes.enumerated().reduce(self) { one, next in
            let (axis, size) = next, length = one.shape[axis]
            if case .constant(let value) = mode {
                func edge(_ count: Int) -> MLTensor { var shape = one.shape; shape[axis] = count; return MLTensor(Array(repeating: Double(value), count: shape.reduce(1, *)), shape, scalarType) }
                return MLTensor(concatenating: [edge(size.before), one, edge(size.after)], alongAxis: axis)
            }
            let skip = mode == .reflection ? 1 : 0
            return one.picking((0..<size.before).reversed().map { $0 + skip } + Array(0..<length) + (0..<size.after).map { length - 1 - skip - $0 }, along: axis)
        }
    }
    /// The last two axes are the height and the width.
    public func resized(to size: (newHeight: Int, newWidth: Int), method: ResizeMethod = .nearestNeighbor) -> MLTensor {
        [(rank - 2, size.newHeight), (rank - 1, size.newWidth)].reduce(self) { one, next in
            let (axis, count) = next, length = one.shape[axis]
            guard case .bilinear(let alignCorners) = method else { return one.picking((0..<count).map { $0 * length / count }, along: axis) }
            let places = (0..<count).map { place -> Double in
                let at = alignCorners ? (count > 1 ? Double(place) * Double(length - 1) / Double(count - 1) : 0) : (Double(place) + 0.5) * Double(length) / Double(count) - 0.5
                return Swift.min(Swift.max(at, 0), Double(length - 1))
            }
            var sizes = Array(repeating: 1, count: rank)
            sizes[axis] = count
            let near = one.picking(places.map { Int($0) }, along: axis), far = one.picking(places.map { Swift.min(Int($0) + 1, length - 1) }, along: axis)
            return near + (far - near) * MLTensor(places.map { $0 - $0.rounded(.down) }, sizes, Float.self)
        }
    }

    // MARK: Parts

    public subscript(ranges: (any MLTensorRangeExpression)?...) -> MLTensor { sliced(ranges.map { $0?._range ?? .init(kind: .slice(from: nil, to: nil, step: 1)) }) }
    public subscript(firstRange: UnboundedRange, trailingRanges: (any MLTensorRangeExpression)?...) -> MLTensor { sliced(MLTensor.kinds([], trailingRanges)) }
    public subscript(firstRange: (any MLTensorRangeExpression)?, secondRange: UnboundedRange, trailingRanges: (any MLTensorRangeExpression)?...) -> MLTensor { sliced(MLTensor.kinds([firstRange], trailingRanges)) }
    public subscript(firstRange: (any MLTensorRangeExpression)?, secondRange: (any MLTensorRangeExpression)?, thirdRange: UnboundedRange, trailingRanges: (any MLTensorRangeExpression)?...) -> MLTensor {
        sliced(MLTensor.kinds([firstRange, secondRange], trailingRanges))
    }
    public subscript(firstRange: (any MLTensorRangeExpression)?, secondRange: (any MLTensorRangeExpression)?, thirdRange: (any MLTensorRangeExpression)?, fourthRange: UnboundedRange, trailingRanges: (any MLTensorRangeExpression)?...) -> MLTensor {
        sliced(MLTensor.kinds([firstRange, secondRange, thirdRange], trailingRanges))
    }
    private static func kinds(_ first: [(any MLTensorRangeExpression)?], _ last: [(any MLTensorRangeExpression)?]) -> [_MLTensorRange] {
        let one: (any MLTensorRangeExpression)? = _MLTensorRange(kind: .all)
        return (first + [one] + last).map { $0?._range ?? .init(kind: .slice(from: nil, to: nil, step: 1)) }
    }
    private func sliced(_ ranges: [_MLTensorRange]) -> MLTensor {
        let used = ranges.filter { switch $0.kind { case .all, .newAxis: false; default: true } }.count
        var axis = 0, part = self, sizes: [Int] = []
        for range in ranges {
            switch range.kind {
            case .all: for _ in 0..<Swift.max(rank - used, 0) { sizes.append(shape[axis]); axis += 1 }
            case .newAxis: sizes.append(1)
            case .squeeze:
                precondition(shape[axis] == 1, "Only an axis of size 1 can be squeezed")
                axis += 1
            case .index(let index):
                part = part.picking([index < 0 ? index + shape[axis] : index], along: axis)
                axis += 1
            case .slice(let from, let to, let step):
                let size = shape[axis]
                func place(_ index: Int) -> Int { Swift.min(Swift.max(index < 0 ? index + size : index, 0), size) }
                let places = Array(stride(from: place(from ?? 0), to: place(to ?? size), by: step))
                part = part.picking(places, along: axis)
                sizes.append(places.count)
                axis += 1
            }
        }
        return part.reshaped(to: sizes + shape.dropFirst(axis))
    }
    public func gathering(atIndices indices: MLTensor, alongAxis axis: Int) -> MLTensor {
        let axis = self.axis(axis), size = shape[axis], places = indices.values.map { $0 < 0 ? Int($0) + size : Int($0) }
        return picking(places, along: axis).reshaped(to: shape[..<axis] + indices.shape + shape[(axis + 1)...])
    }
    /// The last axis of the indices names a place on the first axes of this tensor.
    public func gathering(atIndices indices: MLTensor) -> MLTensor {
        let depth = indices.shape.last ?? 1, strides = contiguousStrides(shape), size = shape.dropFirst(depth).reduce(1, *)
        let found = stride(from: 0, to: indices.scalarCount, by: depth).flatMap { start -> ArraySlice<Double> in
            let at = (0..<depth).reduce(0) { $0 + Int(indices.values[start + $1]) * strides[$1] }
            return values[at..<at + size]
        }
        return MLTensor(found, indices.shape.dropLast() + shape.dropFirst(depth), scalarType)
    }
    public func replacing(with replacement: MLTensor, atIndices indices: MLTensor, alongAxis axis: Int) -> MLTensor {
        let axis = self.axis(axis), first = moving(axis, to: 0), size = first.shape.dropFirst().reduce(1, *)
        let wanted = replacement.isScalar ? nil : replacement.moving(axis, to: 0).values
        var values = first.values
        for (index, place) in indices.values.enumerated() {
            for offset in 0..<size { values[(Int(place) < 0 ? Int(place) + shape[axis] : Int(place)) * size + offset] = wanted?[index * size + offset] ?? replacement.values[0] }
        }
        return MLTensor(values, first.shape, scalarType).moving(0, to: axis)
    }
    public func replacing(atIndices indices: MLTensor, with replacement: some MLTensorScalar, alongAxis axis: Int) -> MLTensor {
        replacing(with: MLTensor([replacement._double], [], scalarType), atIndices: indices, alongAxis: axis)
    }
    public func replacing(with replacement: MLTensor, where mask: MLTensor) -> MLTensor {
        let other = MLTensor.pair(self, replacement, scalarType) { $1 }, chosen = MLTensor.pair(other, mask, Bool.self) { $1 }
        return MLTensor(zip(MLTensor.pair(self, chosen, scalarType) { a, _ in a }.values, zip(other.values, chosen.values)).map { $1.1 != 0 ? $1.0 : $0 }, other.shape, scalarType)
    }

    // MARK: Each scalar by itself

    private func each(_ change: (Double) -> Double) -> MLTensor { MLTensor(values.map(change), shape, scalarType) }
    public func cast<Scalar: MLTensorScalar>(to scalarType: Scalar.Type) -> MLTensor { MLTensor(values, shape, scalarType) }
    public func cast(like other: MLTensor) -> MLTensor { MLTensor(values, shape, other.scalarType) }
    public func abs() -> MLTensor { each(Swift.abs) }
    public func acos() -> MLTensor { each(Foundation.acos) }
    public func acosh() -> MLTensor { each(Foundation.acosh) }
    public func asin() -> MLTensor { each(Foundation.asin) }
    public func asinh() -> MLTensor { each(Foundation.asinh) }
    public func atan() -> MLTensor { each(Foundation.atan) }
    public func atanh() -> MLTensor { each(Foundation.atanh) }
    public func ceil() -> MLTensor { each { $0.rounded(.up) } }
    public func clamped(to bounds: ClosedRange<Float>) -> MLTensor { each { Swift.min(Swift.max($0, Double(bounds.lowerBound)), Double(bounds.upperBound)) } }
    public func cos() -> MLTensor { each(Foundation.cos) }
    public func cosh() -> MLTensor { each(Foundation.cosh) }
    public func exp() -> MLTensor { each(Foundation.exp) }
    public func exp2() -> MLTensor { each { Foundation.pow(2, $0) } }
    public func floor() -> MLTensor { each { $0.rounded(.down) } }
    public func log() -> MLTensor { each(Foundation.log) }
    public func reciprocal() -> MLTensor { each { 1 / $0 } }
    public func round() -> MLTensor { each { $0.rounded(.toNearestOrEven) } }
    public func rsqrt() -> MLTensor { each { 1 / $0.squareRoot() } }
    public func sign() -> MLTensor { each { $0 > 0 ? 1 : $0 < 0 ? -1 : 0 } }
    public func sin() -> MLTensor { each(Foundation.sin) }
    public func sinh() -> MLTensor { each(Foundation.sinh) }
    public func squared() -> MLTensor { each { $0 * $0 } }
    public func squareRoot() -> MLTensor { each { $0.squareRoot() } }
    public func tan() -> MLTensor { each(Foundation.tan) }
    public func tanh() -> MLTensor { each(Foundation.tanh) }
    public func pow(_ exponent: MLTensor) -> MLTensor { MLTensor.pair(self, exponent) { Foundation.pow($0, $1) } }
    public func bandPart(lowerBandCount: Int, upperBandCount: Int) -> MLTensor {
        let width = shape[rank - 1], height = shape[rank - 2]
        return MLTensor(values.enumerated().map { place, value in
            let row = place / width % height, column = place % width
            return (lowerBandCount < 0 || row - column <= lowerBandCount) && (upperBandCount < 0 || column - row <= upperBandCount) ? value : 0
        }, shape, scalarType)
    }

    // MARK: Two tensors

    /// Goes over two tensors at once. An axis of size 1 is repeated for the other's.
    private static func pair(_ a: MLTensor, _ b: MLTensor, _ type: (any MLTensorScalar.Type)? = nil, join: (Double, Double) -> Double) -> MLTensor {
        let type = type ?? wider(a.scalarType, b.scalarType)
        if a.shape == b.shape { return MLTensor(zip(a.values, b.values).map(join), a.shape, type) }
        let rank = Swift.max(a.rank, b.rank)
        func sizes(_ one: MLTensor) -> [Int] { Array(repeating: 1, count: rank - one.rank) + one.shape }
        let shape = zip(sizes(a), sizes(b)).map { x, y in
            precondition(x == y || x == 1 || y == 1, "Tensors of the shapes \(a.shape) and \(b.shape) don’t go together")
            return x == 1 ? y : x
        }
        func spread(_ one: MLTensor) -> [Double] {
            var spread: [Double] = []
            eachOffset(shape, zip(sizes(one), contiguousStrides(sizes(one))).map { $0 == 1 ? 0 : $1 }) { spread.append(one.values[$0]) }
            return spread
        }
        return MLTensor(zip(spread(a), spread(b)).map(join), shape, type)
    }
    private static func test(_ a: MLTensor, _ b: MLTensor, _ is: (Double, Double) -> Bool) -> MLTensor { pair(a, b, Bool.self) { `is`($0, $1) ? 1 : 0 } }

    public static func + (lhs: MLTensor, rhs: MLTensor) -> MLTensor { pair(lhs, rhs, join: +) }
    public static func - (lhs: MLTensor, rhs: MLTensor) -> MLTensor { pair(lhs, rhs, join: -) }
    public static func * (lhs: MLTensor, rhs: MLTensor) -> MLTensor { pair(lhs, rhs, join: *) }
    public static func / (lhs: MLTensor, rhs: MLTensor) -> MLTensor { pair(lhs, rhs, join: /) }
    public static func % (lhs: MLTensor, rhs: MLTensor) -> MLTensor { pair(lhs, rhs) { $0 - $1 * ($0 / $1).rounded(.down) } }
    public static prefix func - (rhs: MLTensor) -> MLTensor { rhs.each { -$0 } }
    public static func += (lhs: inout MLTensor, rhs: MLTensor) { lhs = lhs + rhs }
    public static func -= (lhs: inout MLTensor, rhs: MLTensor) { lhs = lhs - rhs }
    public static func *= (lhs: inout MLTensor, rhs: MLTensor) { lhs = lhs * rhs }
    public static func /= (lhs: inout MLTensor, rhs: MLTensor) { lhs = lhs / rhs }
    public static func %= (lhs: inout MLTensor, rhs: MLTensor) { lhs = lhs % rhs }
    public static func .== (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs, ==) }
    public static func .!= (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs, !=) }
    public static func .< (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs, <) }
    public static func .<= (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs, <=) }
    public static func .> (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs, >) }
    public static func .>= (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs, >=) }
    public static func .& (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs) { $0 != 0 && $1 != 0 } }
    public static func .| (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs) { $0 != 0 || $1 != 0 } }
    public static func .^ (lhs: MLTensor, rhs: MLTensor) -> MLTensor { test(lhs, rhs) { ($0 != 0) != ($1 != 0) } }
    public static prefix func .! (rhs: MLTensor) -> MLTensor { MLTensor(rhs.values.map { $0 == 0 ? 1 : 0 }, rhs.shape, Bool.self) }
    fileprivate static func smaller(_ a: MLTensor, _ b: MLTensor) -> MLTensor { pair(a, b) { Swift.min($0, $1) } }
    fileprivate static func bigger(_ a: MLTensor, _ b: MLTensor) -> MLTensor { pair(a, b) { Swift.max($0, $1) } }

    public func matmul(_ other: MLTensor) -> MLTensor {
        // A list counts as one row on the left and one column on the right.
        let a = rank == 1 ? expandingShape(at: 0) : self, b = other.rank == 1 ? other.expandingShape(at: 1) : other
        let rows = a.shape[a.rank - 2], inner = a.shape[a.rank - 1], columns = b.shape[b.rank - 1]
        precondition(inner == b.shape[b.rank - 2], "Tensors of the shapes \(shape) and \(other.shape) can’t be multiplied")
        // One axis more on each side, then a product and a sum along the axis they share. Row by row it needs less memory.
        if rows > 1 { return MLTensor(concatenating: (0..<rows).map { a.picking([$0], along: a.rank - 2).matmul(b) }, alongAxis: -2).reshaped(to: MLTensor.batch(a, b) + [rows] + (other.rank == 1 ? [] : [columns])) }
        let left = a.reshaped(to: a.shape.dropLast() + [1, inner]), right = b.moving(b.rank - 2, to: b.rank - 1)
        let result = (left * right.reshaped(to: right.shape.dropLast(2) + [1, columns, inner])).sum(alongAxes: -1)
        let batch = result.shape.dropLast(2)
        return result.reshaped(to: batch + (rank == 1 ? [] : [rows]) + (other.rank == 1 ? [] : [columns]))
    }

    private static func batch(_ a: MLTensor, _ b: MLTensor) -> [Int] {
        let one = Array(a.shape.dropLast(2)), other = Array(b.shape.dropLast(2)), rank = Swift.max(one.count, other.count)
        return (0..<rank).map { axis in
            let at = axis - rank
            return Swift.max(at + one.count >= 0 ? one[at + one.count] : 1, at + other.count >= 0 ? other[at + other.count] : 1)
        }
    }

    // MARK: Along axes

    private func reduced(_ axes: [Int], _ keepRank: Bool, _ type: (any MLTensorScalar.Type)? = nil, join: ([Double]) -> Double) -> MLTensor {
        let gone = axes.map(axis), kept = shape.indices.filter { !gone.contains($0) }
        let moved = permuted(kept + gone), size = gone.reduce(1) { $0 * shape[$1] }, count = kept.reduce(1) { $0 * shape[$1] }
        let results = (0..<count).map { join(Array(moved.values[$0 * size..<($0 + 1) * size])) }
        return MLTensor(results, keepRank ? shape.indices.map { gone.contains($0) ? 1 : shape[$0] } : kept.map { shape[$0] }, type ?? scalarType)
    }
    /// Changes each row along an axis into another one.
    private func rows(_ axis: Int, _ type: (any MLTensorScalar.Type)? = nil, _ change: ([Double]) -> [Double]) -> MLTensor {
        let axis = self.axis(axis), last = moving(axis, to: rank - 1), size = shape[axis]
        let results = stride(from: 0, to: scalarCount, by: Swift.max(size, 1)).flatMap { change(Array(last.values[$0..<$0 + size])) }
        return MLTensor(results, last.shape.dropLast() + [results.count * size / Swift.max(scalarCount, 1)], type ?? scalarType).moving(rank - 1, to: axis)
    }
    private static func total(_ values: [Double]) -> Double { values.reduce(0, +) }
    private static func average(_ values: [Double]) -> Double { total(values) / Double(values.count) }
    private static func order(_ values: [Double], _ isFirst: (Double, Double) -> Bool) -> [Double] {
        values.indices.sorted { isFirst(values[$0], values[$1]) || !isFirst(values[$1], values[$0]) && $0 < $1 }.map(Double.init)
    }

    public func sum(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank, join: MLTensor.total) }
    public func sum(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank, join: MLTensor.total) }
    public func product(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank) { $0.reduce(1, *) } }
    public func product(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank) { $0.reduce(1, *) } }
    public func mean(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank, join: MLTensor.average) }
    public func mean(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank, join: MLTensor.average) }
    public func min(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank) { row in row.min()! } }
    public func min(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank) { row in row.min()! } }
    public func max(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank) { row in row.max()! } }
    public func max(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank) { row in row.max()! } }
    public func all(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank, Bool.self) { $0.contains(0) ? 0 : 1 } }
    public func all(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank, Bool.self) { $0.contains(0) ? 0 : 1 } }
    public func any(keepRank: Bool = false) -> MLTensor { reduced(Array(shape.indices), keepRank, Bool.self) { $0.contains { $0 != 0 } ? 1 : 0 } }
    public func any(alongAxes axes: Int..., keepRank: Bool = false) -> MLTensor { reduced(axes, keepRank, Bool.self) { $0.contains { $0 != 0 } ? 1 : 0 } }
    public func argmax() -> MLTensor { flattened().argmax(alongAxis: 0) }
    public func argmax(alongAxis axis: Int, keepRank: Bool = false) -> MLTensor { reduced([axis], keepRank, Int32.self) { Double($0.firstIndex(of: $0.max()!) ?? 0) } }
    public func argmin() -> MLTensor { flattened().argmin(alongAxis: 0) }
    public func argmin(alongAxis axis: Int, keepRank: Bool = false) -> MLTensor { reduced([axis], keepRank, Int32.self) { Double($0.firstIndex(of: $0.min()!) ?? 0) } }
    public func argsort(alongAxis axis: Int = -1, descendingOrder: Bool = false) -> MLTensor { rows(axis, Int32.self) { MLTensor.order($0, descendingOrder ? (>) : (<)) } }
    public func topK(_ k: Int) -> (values: MLTensor, indices: MLTensor) {
        (rows(-1) { Array($0.sorted(by: >).prefix(k)) }, rows(-1, Int32.self) { Array(MLTensor.order($0, >).prefix(k)) })
    }
    public func cumulativeSum(alongAxis axis: Int = 0) -> MLTensor { rows(axis) { var sum = 0.0; return $0.map { sum += $0; return sum } } }
    public func cumulativeProduct(alongAxis axis: Int = 0) -> MLTensor { rows(axis) { var product = 1.0; return $0.map { product *= $0; return product } } }
    public func softmax(alongAxis axis: Int = -1) -> MLTensor {
        rows(axis) { row in
            // The biggest one is taken off first, so that nothing gets too big for a number.
            let top = row.max() ?? 0, powers = row.map { Foundation.exp($0 - top) }, sum = powers.reduce(0, +)
            return powers.map { $0 / sum }
        }
    }
}

/// The type for the result of two: a fraction before a whole number, a whole number before a truth.
private func wider(_ a: any MLTensorScalar.Type, _ b: any MLTensorScalar.Type) -> any MLTensorScalar.Type {
    func rank(_ type: any MLTensorScalar.Type) -> Int { type == Float.self ? 9 : type == Float16.self ? 8 : type == Bool.self ? 0 : type == Int32.self || type == UInt32.self ? 3 : 1 }
    return rank(b) > rank(a) ? b : a
}

public func pointwiseMin(_ lhs: MLTensor, _ rhs: MLTensor) -> MLTensor { .smaller(lhs, rhs) }
public func pointwiseMax(_ lhs: MLTensor, _ rhs: MLTensor) -> MLTensor { .bigger(lhs, rhs) }

public struct MLComputePolicy: Hashable, Sendable {
    let units: MLComputeUnits
    public init(_ computeUnits: MLComputeUnits) { units = computeUnits }
    public static var cpuOnly: MLComputePolicy { .init(.cpuOnly) }
    public static var cpuAndGPU: MLComputePolicy { .init(.cpuAndGPU) }
}
public func withMLTensorComputePolicy<Result>(_ computePolicy: MLComputePolicy, _ body: () throws -> Result) rethrows -> Result { try body() }
public func withMLTensorComputePolicy<R>(_ computePolicy: MLComputePolicy, _ body: () async throws -> R) async rethrows -> R { try await body() }
