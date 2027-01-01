import Foundation
import simd
import struct Charts.Angle2D
import struct Charts.RotationAxis3D
import struct Charts.Rotation3D

// MARK: - What can be moved

public protocol Primitive3D: Codable, Equatable {
    static var zero: Self { get }
    static var infinity: Self { get }
    var isFinite: Bool { get }
    var isNaN: Bool { get }
    var isZero: Bool { get }
    func applying(_ transform: AffineTransform3D) -> Self
    func applying(_ transform: ProjectiveTransform3D) -> Self
    func applying(_ pose: Pose3D) -> Self
    func unapplying(_ transform: AffineTransform3D) -> Self
    func unapplying(_ transform: ProjectiveTransform3D) -> Self
    func unapplying(_ pose: Pose3D) -> Self
    func _transformed(by matrix: simd_double4x4) -> Self
}

extension Primitive3D {
    public func applying(_ transform: AffineTransform3D) -> Self { _transformed(by: transform.matrix4x4) }
    public func applying(_ transform: ProjectiveTransform3D) -> Self { _transformed(by: transform.matrix) }
    public func applying(_ pose: Pose3D) -> Self { _transformed(by: pose.matrix) }
    public func applying(_ scaledPose: ScaledPose3D) -> Self { _transformed(by: scaledPose.matrix) }
    public func unapplying(_ transform: AffineTransform3D) -> Self { _transformed(by: transform.matrix4x4.inverse) }
    public func unapplying(_ transform: ProjectiveTransform3D) -> Self { _transformed(by: transform.matrix.inverse) }
    public func unapplying(_ pose: Pose3D) -> Self { _transformed(by: pose.inverse.matrix) }
    public func unapplying(_ scaledPose: ScaledPose3D) -> Self { _transformed(by: scaledPose.inverse.matrix) }
    public mutating func apply(_ transform: AffineTransform3D) { self = applying(transform) }
    public mutating func apply(_ transform: ProjectiveTransform3D) { self = applying(transform) }
    public mutating func apply(_ pose: Pose3D) { self = applying(pose) }
    public mutating func apply(_ scaledPose: ScaledPose3D) { self = applying(scaledPose) }
    public mutating func unapply(_ transform: AffineTransform3D) { self = unapplying(transform) }
    public mutating func unapply(_ transform: ProjectiveTransform3D) { self = unapplying(transform) }
    public mutating func unapply(_ pose: Pose3D) { self = unapplying(pose) }
    public mutating func unapply(_ scaledPose: ScaledPose3D) { self = unapplying(scaledPose) }
    public static func * (a: AffineTransform3D, b: Self) -> Self { b.applying(a) }
    public static func * (a: ProjectiveTransform3D, b: Self) -> Self { b.applying(a) }
    public static func * (a: Pose3D, b: Self) -> Self { b.applying(a) }
    public static func * (a: ScaledPose3D, b: Self) -> Self { b.applying(a) }
}

public protocol ProjectiveTransformable3D {
    func applying(_ transform: ProjectiveTransform3D) -> Self
}

public protocol Rotatable3D {
    func rotated(by rotation: Rotation3D) -> Self
}
extension Rotatable3D {
    public mutating func rotate(by rotation: Rotation3D) { self = rotated(by: rotation) }
}

public protocol Translatable3D {
    func translated(by vector: Vector3D) -> Self
}
extension Translatable3D {
    public func translated(by size: Size3D) -> Self { translated(by: Vector3D(size)) }
    public mutating func translate(by vector: Vector3D) { self = translated(by: vector) }
    public mutating func translate(by size: Size3D) { self = translated(by: size) }
}

public protocol Scalable3D {
    func scaledBy(x: Double, y: Double, z: Double) -> Self
}
extension Scalable3D {
    public func scaled(by size: Size3D) -> Self { scaledBy(x: size.width, y: size.height, z: size.depth) }
    public func uniformlyScaled(by scale: Double) -> Self { scaledBy(x: scale, y: scale, z: scale) }
    public mutating func scaleBy(x: Double = 1, y: Double = 1, z: Double = 1) { self = scaledBy(x: x, y: y, z: z) }
    public mutating func scale(by size: Size3D) { self = scaled(by: size) }
    public mutating func uniformlyScale(by scale: Double) { self = uniformlyScaled(by: scale) }
}

public protocol Shearable3D {
    func sheared(_ shear: AxisWithFactors) -> Self
}
extension Shearable3D {
    public mutating func shear(_ shear: AxisWithFactors) { self = sheared(shear) }
}

public protocol Volumetric {
    var size: Size3D { get }
    func contains(_ other: Self) -> Bool
    func contains(point: Point3D) -> Bool
    func union(_ other: Self) -> Self
    func intersection(_ other: Self) -> Self?
}
extension Volumetric {
    public func contains(anyOf points: [Point3D]) -> Bool { points.contains { contains(point: $0) } }
    public func containsAny(of points: [Point3D]) -> Bool { contains(anyOf: points) }
    public mutating func formUnion(_ other: Self) { self = union(other) }
    /// Two that don't touch have nothing in common, and this one stays as it is.
    public mutating func formIntersection(_ other: Self) { self = intersection(other) ?? self }
}

// MARK: - Matrices

extension simd_double4x4 {
    var turning: simd_double3x3 {
        func three(_ v: simd_double4) -> simd_double3 { simd_double3(v.x, v.y, v.z) }
        return simd_double3x3(three(columns.0), three(columns.1), three(columns.2))
    }
    var moving: simd_double3 {
        get { simd_double3(columns.3.x, columns.3.y, columns.3.z) }
        set { columns.3 = simd_double4(newValue, columns.3.w) }
    }
    init(_ turning: simd_double3x3, _ moving: simd_double3 = .zero) {
        let (a, b, c) = turning.columns
        self.init(simd_double4(a, 0), simd_double4(b, 0), simd_double4(c, 0), simd_double4(moving, 1))
    }
    init(scale: Size3D, rotation: Rotation3D, translation: simd_double3) {
        self.init(rotation.turning * simd_double3x3(diagonal: scale.vector), translation)
    }
    init(_ m: simd_float4x4) {
        self.init(simd_double4(m.columns.0), simd_double4(m.columns.1), simd_double4(m.columns.2), simd_double4(m.columns.3))
    }
    var numbers: [Double] { [columns.0, columns.1, columns.2, columns.3].flatMap { [$0.x, $0.y, $0.z, $0.w] } }
    var bottom: simd_double4 { simd_double4(columns.0.w, columns.1.w, columns.2.w, columns.3.w) }
    var isAffine: Bool { bottom == simd_double4(0, 0, 0, 1) }
    var sizes: simd_double3 { simd_double3(simd_length(turning.columns.0), simd_length(turning.columns.1), simd_length(turning.columns.2)) }
    var isInvertible: Bool { abs(determinant) > 1e-15 }
    /// The turn, when there is nothing but turning, scaling and moving.
    var rotation: Rotation3D? {
        let s = sizes, (a, b, c) = turning.columns
        guard s.x > 0, s.y > 0, s.z > 0, turning.determinant > 0 else { return nil }
        let turn = simd_double3x3(a / s.x, b / s.y, c / s.z)
        guard abs(simd_dot(turn.columns.0, turn.columns.1)) < 1e-6, abs(simd_dot(turn.columns.1, turn.columns.2)) < 1e-6, abs(simd_dot(turn.columns.0, turn.columns.2)) < 1e-6 else { return nil }
        return Rotation3D(turning: turn)
    }
    func isUniform(over dimensions: Dimension3DSet) -> Bool {
        let s = sizes, chosen = [(Dimension3DSet.x, s.x), (.y, s.y), (.z, s.z)].filter { dimensions.contains($0.0) }.map(\.1)
        return chosen.allSatisfy { abs($0 - chosen[0]) <= 1e-9 }
    }
    func isNear(_ other: simd_double4x4, _ tolerance: Double) -> Bool { zip(numbers, other.numbers).allSatisfy { abs($0 - $1) <= tolerance } }
}

/// What the two transforms share: a matrix of four by four.
public protocol _SpatialTransform: Codable, Hashable, Sendable, CustomStringConvertible, Rotatable3D, Translatable3D, Scalable3D, Shearable3D {
    var _matrix: simd_double4x4 { get set }
    init(_matrix: simd_double4x4)
}

extension _SpatialTransform {
    public init() { self.init(_matrix: simd_double4x4(1)) }
    public init(scale: Size3D = Size3D(width: 1.0, height: 1, depth: 1), rotation: Rotation3D = .zero, translation: Vector3D = .zero) {
        self.init(_matrix: simd_double4x4(scale: scale, rotation: rotation, translation: translation.vector))
    }
    public init(scale: Size3D = Size3D(width: 1.0, height: 1, depth: 1), rotation: Rotation3D = .zero, translation: Size3D) {
        self.init(scale: scale, rotation: rotation, translation: Vector3D(translation))
    }
    public init(translation: Size3D) { self.init(scale: .one, rotation: .zero, translation: Vector3D(translation)) }
    public init(shear: AxisWithFactors) { self.init(_matrix: simd_double4x4(shear.matrix)) }
    public init(pose: Pose3D) { self.init(_matrix: pose.matrix) }
    public init(scaledPose: ScaledPose3D) { self.init(_matrix: scaledPose.matrix) }

    public static var identity: Self { Self() }
    public var isIdentity: Bool { self == .identity }
    public var translation: Vector3D {
        get { Vector3D(vector: _matrix.moving) }
        set { _matrix.moving = newValue.vector }
    }
    public var offset: Vector3D {
        get { translation }
        set { translation = newValue }
    }
    public var rotation: Rotation3D? { _matrix.rotation }
    public var isInvertible: Bool { _matrix.isInvertible }
    public var inverse: Self? { isInvertible ? Self(_matrix: _matrix.inverse) : nil }
    public func inverted() -> Self? { inverse }
    public var isRectilinear: Bool {
        // Each axis lands on one axis.
        [_matrix.turning.columns.0, _matrix.turning.columns.1, _matrix.turning.columns.2].allSatisfy { c in [c.x, c.y, c.z].filter { abs($0) > 1e-9 }.count == 1 }
    }
    public var isTranslation: Bool { simd_double4x4(_matrix.turning) == simd_double4x4(1) && _matrix.isAffine }
    public var isUniform: Bool { _matrix.isUniform(over: .all) }
    public func isUniform(overDimensions: Dimension3DSet) -> Bool { _matrix.isUniform(over: overDimensions) }
    public func isApproximatelyEqual(to other: Self, tolerance: Double = sqrt(.ulpOfOne)) -> Bool { _matrix.isNear(other._matrix, tolerance) }

    public static func * (a: Self, b: Self) -> Self { Self(_matrix: a._matrix * b._matrix) }
    public static func *= (a: inout Self, b: Self) { a = a * b }
    public func concatenating(_ transform: Self) -> Self { self * transform }

    public func rotated(by rotation: Rotation3D) -> Self { Self(_matrix: simd_double4x4(rotation.turning) * _matrix) }
    public func translated(by vector: Vector3D) -> Self {
        var moved = self
        moved.translation += vector
        return moved
    }
    public func scaledBy(x: Double = 1, y: Double = 1, z: Double = 1) -> Self { Self(_matrix: simd_double4x4(diagonal: simd_double4(x, y, z, 1)) * _matrix) }
    public func sheared(_ shear: AxisWithFactors) -> Self { Self(_matrix: simd_double4x4(shear.matrix) * _matrix) }
    public func flipped(along axis: Axis3D) -> Self { Self(_matrix: simd_double4x4(diagonal: simd_double4(axis.flip, 1)) * _matrix) }
    public mutating func flip(along axis: Axis3D) { self = flipped(along: axis) }
    /// The same change, seen from another place.
    public func changeBasis(from: Self = .identity, to: Self) -> Self? {
        guard let fromInverse = from.inverse, let toInverse = to.inverse else { return nil }
        return toInverse * from * self * fromInverse * to
    }

    public func hash(into hasher: inout Hasher) { hasher.combine(_matrix.numbers) }
    public var description: String { "\(Self.self)(\(_matrix.numbers))" }
    public func encode(to encoder: any Encoder) throws { try _matrix.numbers.encode(to: encoder) }
    public init(from decoder: any Decoder) throws {
        let n = try [Double](from: decoder)
        guard n.count == 16 else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "A transform has 16 numbers.")) }
        self.init(_matrix: simd_double4x4((0..<4).map { simd_double4(n[$0 * 4], n[$0 * 4 + 1], n[$0 * 4 + 2], n[$0 * 4 + 3]) }))
    }
}

public struct AffineTransform3D: _SpatialTransform {
    public var _matrix: simd_double4x4
    public init(_matrix: simd_double4x4) { self._matrix = _matrix }
    public init?(_ matrix: simd_double4x4) {
        guard matrix.isAffine else { return nil }
        _matrix = matrix
    }
    public init?(_ matrix: simd_float4x4) { self.init(simd_double4x4(matrix)) }
    public init?(matrix: simd_double4x4) { self.init(matrix) }
    public init?(matrix: simd_float4x4) { self.init(matrix) }
    public init(truncating matrix: simd_double4x4) { _matrix = simd_double4x4(matrix.turning, matrix.moving) }
    public init(truncating matrix: simd_float4x4) { self.init(truncating: simd_double4x4(matrix)) }
    public init(truncating transform: ProjectiveTransform3D) { self.init(truncating: transform.matrix) }
    public init?(projectiveTransform transform: ProjectiveTransform3D) { self.init(transform.matrix) }

    public var matrix4x4: simd_double4x4 { _matrix }
    public var matrix3x3: simd_double3x3 { _matrix.turning }
    public var columns: (Vector3D, Vector3D, Vector3D, Vector3D) {
        let turning = _matrix.turning.columns
        return (Vector3D(vector: turning.0), Vector3D(vector: turning.1), Vector3D(vector: turning.2), translation)
    }
    public var scale: Size3D { Size3D(vector: _matrix.sizes) }
}

public struct ProjectiveTransform3D: _SpatialTransform {
    public var _matrix: simd_double4x4
    public init(_matrix: simd_double4x4) { self._matrix = _matrix }
    public init(_ matrix: simd_double4x4) { _matrix = matrix }
    public init(_ matrix: simd_float4x4) { _matrix = simd_double4x4(matrix) }
    public init(matrix: simd_double4x4) { _matrix = matrix }
    public init(matrix: simd_float4x4) { self.init(matrix) }
    public init(_ transform: AffineTransform3D) { _matrix = transform.matrix4x4 }
    public init(fovyRadians: Double, aspectRatio: Double, nearZ: Double, farZ: Double, reverseZ: Bool) {
        let top = nearZ * Foundation.tan(fovyRadians / 2)
        self.init(leftTangent: top * aspectRatio / nearZ, rightTangent: top * aspectRatio / nearZ, topTangent: top / nearZ, bottomTangent: top / nearZ, nearZ: nearZ, farZ: farZ, reverseZ: reverseZ)
    }
    public init(fovyRadians: Double, aspectRatio: Double, nearZ: Double, farZ: Double) { self.init(fovyRadians: fovyRadians, aspectRatio: aspectRatio, nearZ: nearZ, farZ: farZ, reverseZ: false) }
    public init(fovY: Angle2D, aspectRatio: Double, nearZ: Double, farZ: Double) { self.init(fovyRadians: fovY.radians, aspectRatio: aspectRatio, nearZ: nearZ, farZ: farZ) }
    public init(fovY: Angle2D, aspectRatio: Double, nearZ: Double, farZ: Double, reverseZ: Bool) { self.init(fovyRadians: fovY.radians, aspectRatio: aspectRatio, nearZ: nearZ, farZ: farZ, reverseZ: reverseZ) }
    /// A view that looks along the negative z-axis, with depths from 0 to 1.
    public init(leftTangent: Double, rightTangent: Double, topTangent: Double, bottomTangent: Double, nearZ: Double, farZ: Double, reverseZ: Bool) {
        let width = leftTangent + rightTangent, height = topTangent + bottomTangent
        let endless = farZ.isInfinite, depth = farZ - nearZ
        let scale = reverseZ ? (endless ? 0 : nearZ / depth) : (endless ? -1 : -farZ / depth)
        let move = reverseZ ? (endless ? nearZ : farZ * nearZ / depth) : (endless ? -nearZ : -farZ * nearZ / depth)
        _matrix = simd_double4x4(
            simd_double4(2 / width, 0, 0, 0), simd_double4(0, 2 / height, 0, 0),
            simd_double4((rightTangent - leftTangent) / width, (topTangent - bottomTangent) / height, scale, -1), simd_double4(0, 0, move, 0)
        )
    }

    public var matrix: simd_double4x4 {
        get { _matrix }
        set { _matrix = newValue }
    }
    public var isAffine: Bool { _matrix.isAffine }
    public func is3DProjection() -> Bool { !isAffine && isInvertible }
    public var scaleComponent: Size3D { Size3D(vector: _matrix.sizes) }
    public var scale: Size3D? { isAffine ? scaleComponent : nil }
}

// MARK: - Poses

public struct Pose3D: Codable, Hashable, Sendable, CustomStringConvertible, Rotatable3D, Translatable3D {
    public var position: Point3D
    public var rotation: Rotation3D

    public init() { self.init(position: Point3D.zero, rotation: Rotation3D.identity) }
    public init(position: Point3D = .zero, rotation: Rotation3D) {
        self.position = position
        self.rotation = rotation
    }
    public init(position: simd_float3 = .zero, rotation: simd_quatf) { self.init(position: Point3D(position), rotation: Rotation3D(rotation)) }
    public init(forward: Vector3D, up: Vector3D = Vector3D(x: 0, y: 1, z: 0)) { self.init(rotation: Rotation3D(forward: forward, up: up)) }
    public init(position: Point3D = .zero, target: Point3D, up: Vector3D = Vector3D(x: 0, y: 1, z: 0)) {
        self.init(position: position, rotation: Rotation3D(position: position, target: target, up: up))
    }
    /// Nil when the matrix does more than turning and moving.
    public init?(_ matrix: simd_double4x4) {
        guard matrix.isAffine, simd_length(matrix.sizes - .one) < 1e-5, let rotation = matrix.rotation else { return nil }
        self.init(position: Point3D(vector: matrix.moving), rotation: rotation)
    }
    public init?(_ matrix: simd_float4x4) { self.init(simd_double4x4(matrix)) }
    public init?(matrix: simd_double4x4) { self.init(matrix) }
    public init?(matrix: simd_float4x4) { self.init(matrix) }
    public init?(transform: AffineTransform3D) { self.init(transform.matrix4x4) }
    public init?(transform: ProjectiveTransform3D) { self.init(transform.matrix) }

    public static let identity = Pose3D()
    public var isIdentity: Bool { position.isZero && rotation.isIdentity }
    public var matrix: simd_double4x4 { simd_double4x4(rotation.turning, position.vector) }
    public var inverse: Pose3D { Pose3D(position: -position.rotated(by: rotation.inverse), rotation: rotation.inverse) }
    public var description: String { "(position: \(position), rotation: \(rotation))" }
    public func isApproximatelyEqual(to other: Pose3D, tolerance: Double = sqrt(.ulpOfOne)) -> Bool {
        position.isApproximatelyEqual(to: other.position, tolerance: tolerance) && rotation.isApproximatelyEqual(to: other.rotation, tolerance: tolerance)
    }

    public static func * (a: Pose3D, b: Pose3D) -> Pose3D { Pose3D(position: b.position.applying(a), rotation: a.rotation * b.rotation) }
    public static func *= (a: inout Pose3D, b: Pose3D) { a = a * b }
    public func concatenating(_ transform: Pose3D) -> Pose3D { self * transform }
    public func concatenating(_ transform: ScaledPose3D) -> ScaledPose3D { self * transform }
    public func rotated(by rotation: Rotation3D) -> Pose3D { Pose3D(position: position, rotation: rotation * self.rotation) }
    public func translated(by vector: Vector3D) -> Pose3D { Pose3D(position: position + vector, rotation: rotation) }
    /// As in a mirror across the axis.
    public func flipped(along axis: Axis3D) -> Pose3D {
        let turn = rotation.vector, flip = axis.flip
        return Pose3D(position: Point3D(vector: position.vector * flip), rotation: Rotation3D(turn: simd_double4(-turn.x * flip.x, -turn.y * flip.y, -turn.z * flip.z, turn.w)))
    }
    public mutating func flip(along axis: Axis3D) { self = flipped(along: axis) }
}

public struct ScaledPose3D: Codable, Hashable, Sendable, CustomStringConvertible, Rotatable3D, Translatable3D {
    public var position: Point3D
    public var rotation: Rotation3D
    public var scale: Double

    public init() { self.init(rotation: .identity) }
    public init(position: Point3D = .zero, rotation: Rotation3D, scale: Double = 1) {
        self.position = position
        self.rotation = rotation
        self.scale = scale
    }
    public init(forward: Vector3D, scale: Double = 1, up: Vector3D = Vector3D(x: 0, y: 1, z: 0)) { self.init(rotation: Rotation3D(forward: forward, up: up), scale: scale) }
    public init(position: Point3D = .zero, target: Point3D, scale: Double = 1, up: Vector3D = Vector3D(x: 0, y: 1, z: 0)) {
        self.init(position: position, rotation: Rotation3D(position: position, target: target, up: up), scale: scale)
    }
    public init?(_ matrix: simd_double4x4) {
        guard matrix.isAffine, matrix.isUniform(over: .all) || simd_length(matrix.sizes - matrix.sizes.x) < 1e-5, let rotation = matrix.rotation else { return nil }
        self.init(position: Point3D(vector: matrix.moving), rotation: rotation, scale: matrix.sizes.x)
    }
    public init?(_ matrix: simd_float4x4) { self.init(simd_double4x4(matrix)) }
    public init?(transform: AffineTransform3D) { self.init(transform.matrix4x4) }
    public init?(transform: ProjectiveTransform3D) { self.init(transform.matrix) }

    public static let identity = ScaledPose3D()
    public var isIdentity: Bool { position.isZero && rotation.isIdentity && scale == 1 }
    public var matrix: simd_double4x4 { simd_double4x4(scale: Size3D(width: scale, height: scale, depth: scale), rotation: rotation, translation: position.vector) }
    public var inverse: ScaledPose3D {
        ScaledPose3D(position: -position.rotated(by: rotation.inverse) / scale, rotation: rotation.inverse, scale: 1 / scale)
    }
    public var description: String { "(position: \(position), rotation: \(rotation), scale: \(scale))" }
    public func isApproximatelyEqual(to other: ScaledPose3D, tolerance: Double = sqrt(.ulpOfOne)) -> Bool {
        position.isApproximatelyEqual(to: other.position, tolerance: tolerance) && rotation.isApproximatelyEqual(to: other.rotation, tolerance: tolerance) && abs(scale - other.scale) <= tolerance
    }

    public static func * (a: ScaledPose3D, b: ScaledPose3D) -> ScaledPose3D { ScaledPose3D(position: b.position.applying(a), rotation: a.rotation * b.rotation, scale: a.scale * b.scale) }
    public static func * (a: ScaledPose3D, b: Pose3D) -> ScaledPose3D { a * ScaledPose3D(position: b.position, rotation: b.rotation) }
    public static func * (a: Pose3D, b: ScaledPose3D) -> ScaledPose3D { ScaledPose3D(position: a.position, rotation: a.rotation) * b }
    public static func *= (a: inout ScaledPose3D, b: ScaledPose3D) { a = a * b }
    public func concatenating(_ transform: ScaledPose3D) -> ScaledPose3D { self * transform }
    public func concatenating(_ transform: Pose3D) -> ScaledPose3D { self * transform }
    public func rotated(by rotation: Rotation3D) -> ScaledPose3D { ScaledPose3D(position: position, rotation: rotation * self.rotation, scale: scale) }
    public func translated(by vector: Vector3D) -> ScaledPose3D { ScaledPose3D(position: position + vector, rotation: rotation, scale: scale) }
    public func flipped(along axis: Axis3D) -> ScaledPose3D {
        let mirrored = Pose3D(position: position, rotation: rotation).flipped(along: axis)
        return ScaledPose3D(position: mirrored.position, rotation: mirrored.rotation, scale: scale)
    }
    public mutating func flip(along axis: Axis3D) { self = flipped(along: axis) }
}
