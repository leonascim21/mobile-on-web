// A browser version of Apple's Spatial: points, vectors, sizes, boxes, rotations and transforms in three dimensions,
// all calculated for real. Angles and rotations are the ones Swift Charts has here, so an app can use both frameworks.
@_exported import Foundation
@_exported import simd
@_exported import struct Charts.Angle2D
@_exported import struct Charts.RotationAxis3D
@_exported import struct Charts.Rotation3D

/// What points, vectors and sizes share: three numbers.
public protocol _SpatialTriple: Codable, Hashable, Sendable, CustomStringConvertible, Primitive3D {
    var vector: simd_double3 { get set }
    init(vector: simd_double3)
}

extension _SpatialTriple {
    public init(_ xyz: simd_double3) { self.init(vector: xyz) }
    public init(_ xyz: simd_float3) { self.init(vector: simd_double3(xyz)) }

    public static var infinity: Self { Self(vector: simd_double3(repeating: .infinity)) }
    public var isFinite: Bool { vector.x.isFinite && vector.y.isFinite && vector.z.isFinite }
    public var isNaN: Bool { vector.x.isNaN || vector.y.isNaN || vector.z.isNaN }
    public var isZero: Bool { vector == .zero }
    public var description: String { "(x: \(vector.x), y: \(vector.y), z: \(vector.z))" }

    public func isApproximatelyEqual(to other: Self, tolerance: Double = sqrt(.ulpOfOne)) -> Bool { simd_length(vector - other.vector) <= tolerance }

    public static prefix func - (a: Self) -> Self { Self(vector: -a.vector) }
    public static func * (a: Self, b: Double) -> Self { Self(vector: a.vector * b) }
    public static func * (a: Double, b: Self) -> Self { Self(vector: a * b.vector) }
    public static func / (a: Self, b: Double) -> Self { Self(vector: a.vector / b) }
    public static func *= (a: inout Self, b: Double) { a.vector *= b }
    public static func /= (a: inout Self, b: Double) { a.vector /= b }

    public mutating func clamp(to rect: Rect3D) { self = clamped(to: rect) }
    public func clamped(to rect: Rect3D) -> Self { Self(vector: simd_clamp(vector, rect.min.vector, rect.max.vector)) }
}

// MARK: - Points

public struct Point3D: _SpatialTriple, Rotatable3D, Translatable3D, ProjectiveTransformable3D {
    public var x: Double, y: Double, z: Double

    public init() { self.init(x: 0.0, y: 0.0, z: 0.0) }
    public init(x: Double = 0, y: Double = 0, z: Double = 0) {
        self.x = x
        self.y = y
        self.z = z
    }
    @_disfavoredOverload
    public init<T: BinaryFloatingPoint>(x: T, y: T, z: T) { self.init(x: Double(x), y: Double(y), z: Double(z)) }
    public init(vector: simd_double3) { self.init(x: vector.x, y: vector.y, z: vector.z) }
    public init(_ xyz: Vector3D) { self.init(vector: xyz.vector) }
    public init(_ size: Size3D) { self.init(vector: size.vector) }
    public init(_ coords: SphericalCoordinates3D) { self.init(vector: coords.cartesian) }

    public static let zero = Point3D()
    public var vector: simd_double3 {
        get { simd_double3(x, y, z) }
        set { (x, y, z) = (newValue.x, newValue.y, newValue.z) }
    }

    public func distance(to other: Point3D) -> Double { simd_distance(vector, other.vector) }
    public func rotation(to other: Point3D) -> Rotation3D { Vector3D(self).rotation(to: Vector3D(other)) }
    public func rotated(by rotation: Rotation3D) -> Point3D { Point3D(vector: rotation.turned(vector)) }
    public func rotated(by rotation: Rotation3D, around pivot: Point3D) -> Point3D { Point3D(vector: rotation.turned(vector - pivot.vector) + pivot.vector) }
    public func translated(by vector: Vector3D) -> Point3D { self + vector }
    public func _transformed(by matrix: simd_double4x4) -> Point3D {
        let moved = matrix * simd_double4(x, y, z, 1)
        return Point3D(x: moved.x / moved.w, y: moved.y / moved.w, z: moved.z / moved.w)
    }

    public static func + (a: Point3D, b: Vector3D) -> Point3D { Point3D(vector: a.vector + b.vector) }
    public static func + (a: Vector3D, b: Point3D) -> Point3D { Point3D(vector: a.vector + b.vector) }
    public static func + (a: Point3D, b: Size3D) -> Point3D { Point3D(vector: a.vector + b.vector) }
    public static func + (a: Size3D, b: Point3D) -> Point3D { Point3D(vector: a.vector + b.vector) }
    public static func - (a: Point3D, b: Point3D) -> Vector3D { Vector3D(vector: a.vector - b.vector) }
    public static func - (a: Point3D, b: Vector3D) -> Point3D { Point3D(vector: a.vector - b.vector) }
    public static func - (a: Vector3D, b: Point3D) -> Point3D { Point3D(vector: a.vector - b.vector) }
    public static func - (a: Point3D, b: Size3D) -> Point3D { Point3D(vector: a.vector - b.vector) }
    public static func - (a: Size3D, b: Point3D) -> Point3D { Point3D(vector: a.vector - b.vector) }
    public static func += (a: inout Point3D, b: Vector3D) { a = a + b }
    public static func += (a: inout Point3D, b: Size3D) { a = a + b }
    public static func -= (a: inout Point3D, b: Vector3D) { a = a - b }
    public static func -= (a: inout Point3D, b: Size3D) { a = a - b }
}

// MARK: - Vectors

public struct Vector3D: _SpatialTriple, AdditiveArithmetic, Rotatable3D, Scalable3D, Shearable3D, ProjectiveTransformable3D {
    public var x: Double, y: Double, z: Double

    public init() { self.init(x: 0.0, y: 0.0, z: 0.0) }
    public init(x: Double = 0, y: Double = 0, z: Double = 0) {
        self.x = x
        self.y = y
        self.z = z
    }
    @_disfavoredOverload
    public init<T: BinaryFloatingPoint>(x: T, y: T, z: T) { self.init(x: Double(x), y: Double(y), z: Double(z)) }
    public init(vector: simd_double3) { self.init(x: vector.x, y: vector.y, z: vector.z) }
    public init(_ point: Point3D) { self.init(vector: point.vector) }
    public init(_ size: Size3D) { self.init(vector: size.vector) }
    public init(_ axis: RotationAxis3D) { self.init(x: axis.x, y: axis.y, z: axis.z) }
    public init(_ coords: SphericalCoordinates3D) { self.init(vector: coords.cartesian) }

    public static let zero = Vector3D()
    public static let right = Vector3D(x: 1, y: 0, z: 0)
    public static let up = Vector3D(x: 0, y: 1, z: 0)
    public static let forward = Vector3D(x: 0, y: 0, z: 1)
    public var vector: simd_double3 {
        get { simd_double3(x, y, z) }
        set { (x, y, z) = (newValue.x, newValue.y, newValue.z) }
    }

    public var length: Double { simd_length(vector) }
    public var lengthSquared: Double { simd_length_squared(vector) }
    public var normalized: Vector3D { length == 0 ? self : Vector3D(vector: vector / length) }
    public mutating func normalize() { self = normalized }
    public func dot(_ other: Vector3D) -> Double { simd_dot(vector, other.vector) }
    public func cross(_ other: Vector3D) -> Vector3D { Vector3D(vector: simd_cross(vector, other.vector)) }
    public func projected(_ other: Vector3D) -> Vector3D { other.isZero ? .zero : Vector3D(vector: simd_project(vector, other.vector)) }
    public func reflected(_ normal: Vector3D) -> Vector3D { Vector3D(vector: simd_reflect(vector, normal.vector)) }

    /// The shortest turn that makes this vector point where the other one does.
    public func rotation(to other: Vector3D) -> Rotation3D {
        let from = normalized, to = other.normalized
        guard !from.isZero, !to.isZero else { return .identity }
        let across = from.cross(to), angle = Foundation.atan2(across.length, from.dot(to))
        if across.length > 1e-12 { return Rotation3D(angle: Angle2D(radians: angle), axis: RotationAxis3D(across.normalized)) }
        if angle < 1 { return .identity }
        // Half a turn, about any axis across it.
        let axis = from.cross(abs(from.x) < 0.9 ? .right : .up).normalized
        return Rotation3D(angle: Angle2D(radians: .pi), axis: RotationAxis3D(axis))
    }
    public func rotated(by rotation: Rotation3D) -> Vector3D { Vector3D(vector: rotation.turned(vector)) }
    public func scaledBy(x: Double = 1, y: Double = 1, z: Double = 1) -> Vector3D { Vector3D(x: self.x * x, y: self.y * y, z: self.z * z) }
    public func sheared(_ shear: AxisWithFactors) -> Vector3D { Vector3D(vector: shear.matrix * vector) }
    // A direction has no place, so it isn't moved.
    public func _transformed(by matrix: simd_double4x4) -> Vector3D { Vector3D(vector: matrix.turning * vector) }

    public static func lerp(from: Vector3D, to: Vector3D, t: Vector3D) -> Vector3D { Vector3D(vector: simd_mix(from.vector, to.vector, t.vector)) }
    public static func smoothstep(edge0: Vector3D, edge1: Vector3D, x: Vector3D) -> Vector3D {
        let t = simd_clamp((x.vector - edge0.vector) / (edge1.vector - edge0.vector), .zero, .one)
        return Vector3D(vector: t * t * (3 - 2 * t))
    }

    public static func + (a: Vector3D, b: Vector3D) -> Vector3D { Vector3D(vector: a.vector + b.vector) }
    public static func - (a: Vector3D, b: Vector3D) -> Vector3D { Vector3D(vector: a.vector - b.vector) }
    public static func + (a: Vector3D, b: Size3D) -> Size3D { Size3D(vector: a.vector + b.vector) }
    public static func - (a: Vector3D, b: Size3D) -> Size3D { Size3D(vector: a.vector - b.vector) }
    public static func += (a: inout Vector3D, b: Vector3D) { a = a + b }
    public static func -= (a: inout Vector3D, b: Vector3D) { a = a - b }
}

// MARK: - Sizes

public struct Size3D: _SpatialTriple, AdditiveArithmetic, Rotatable3D, Scalable3D, Shearable3D, Volumetric {
    public var width: Double, height: Double, depth: Double

    public init() { self.init(width: 0.0, height: 0.0, depth: 0.0) }
    public init(width: Double = 0, height: Double = 0, depth: Double = 0) {
        self.width = width
        self.height = height
        self.depth = depth
    }
    @_disfavoredOverload
    public init<T: BinaryFloatingPoint>(width: T, height: T, depth: T) { self.init(width: Double(width), height: Double(height), depth: Double(depth)) }
    public init(vector: simd_double3) { self.init(width: vector.x, height: vector.y, depth: vector.z) }
    public init(_ point: Point3D) { self.init(vector: point.vector) }
    public init(_ xyz: Vector3D) { self.init(vector: xyz.vector) }

    public static let zero = Size3D()
    public static let one = Size3D(width: 1, height: 1, depth: 1)
    public var vector: simd_double3 {
        get { simd_double3(width, height, depth) }
        set { (width, height, depth) = (newValue.x, newValue.y, newValue.z) }
    }
    public var description: String { "(width: \(width), height: \(height), depth: \(depth))" }

    public var size: Size3D { self }
    public func contains(_ other: Size3D) -> Bool { width >= other.width && height >= other.height && depth >= other.depth }
    public func contains(point: Point3D) -> Bool { Rect3D(origin: .zero, size: self).contains(point: point) }
    public func union(_ other: Size3D) -> Size3D { Size3D(vector: simd_max(vector, other.vector)) }
    public func intersection(_ other: Size3D) -> Size3D? { Size3D(vector: simd_min(vector, other.vector)) }

    /// The box that holds a box of this size after the turn.
    public func rotated(by rotation: Rotation3D) -> Size3D { Rect3D(center: .zero, size: self).rotated(by: rotation).size }
    public func scaledBy(x: Double = 1, y: Double = 1, z: Double = 1) -> Size3D { Size3D(width: width * x, height: height * y, depth: depth * z) }
    public func sheared(_ shear: AxisWithFactors) -> Size3D { Size3D(vector: shear.matrix * vector) }
    public func _transformed(by matrix: simd_double4x4) -> Size3D { Rect3D(origin: .zero, size: self)._transformed(by: matrix).size }

    public static func + (a: Size3D, b: Size3D) -> Size3D { Size3D(vector: a.vector + b.vector) }
    public static func - (a: Size3D, b: Size3D) -> Size3D { Size3D(vector: a.vector - b.vector) }
    public static func + (a: Size3D, b: Vector3D) -> Size3D { Size3D(vector: a.vector + b.vector) }
    public static func - (a: Size3D, b: Vector3D) -> Size3D { Size3D(vector: a.vector - b.vector) }
    public static func += (a: inout Size3D, b: Size3D) { a = a + b }
    public static func -= (a: inout Size3D, b: Size3D) { a = a - b }
    public static func += (a: inout Size3D, b: Vector3D) { a = a + b }
    public static func -= (a: inout Size3D, b: Vector3D) { a = a - b }
}

// MARK: - Boxes

public struct Rect3D: Codable, Hashable, Sendable, CustomStringConvertible, Primitive3D, Rotatable3D, Translatable3D, Scalable3D, Shearable3D, Volumetric, ProjectiveTransformable3D {
    public var origin: Point3D
    public var size: Size3D

    public init() { self.init(origin: Point3D.zero, size: Size3D.zero) }
    public init(origin: Point3D, size: Size3D) {
        self.origin = origin
        self.size = size
    }
    public init(origin: Vector3D = .zero, size: Vector3D) { self.init(origin: Point3D(origin), size: Size3D(size)) }
    public init(origin: simd_double3 = .zero, size: simd_double3) { self.init(origin: Point3D(origin), size: Size3D(size)) }
    public init(origin: simd_float3 = .zero, size: simd_float3) { self.init(origin: Point3D(origin), size: Size3D(size)) }
    public init(center: Point3D, size: Size3D) { self.init(origin: Point3D(vector: center.vector - size.vector / 2), size: size) }
    public init(center: Vector3D = .zero, size: Vector3D) { self.init(center: Point3D(center), size: Size3D(size)) }
    public init(center: simd_double3 = .zero, size: simd_double3) { self.init(center: Point3D(center), size: Size3D(size)) }
    public init(center: simd_float3 = .zero, size: simd_float3) { self.init(center: Point3D(center), size: Size3D(size)) }
    /// The smallest box around the points.
    public init(points: [Point3D]) {
        guard let first = points.first?.vector else { self.init(); return }
        let low = points.reduce(first) { simd_min($0, $1.vector) }, high = points.reduce(first) { simd_max($0, $1.vector) }
        self.init(origin: Point3D(vector: low), size: Size3D(vector: high - low))
    }

    public static let zero = Rect3D()
    public static let infinity = Rect3D(origin: Point3D(vector: simd_double3(repeating: -.infinity)), size: .infinity)

    public var min: Point3D { Point3D(vector: simd_min(origin.vector, origin.vector + size.vector)) }
    public var max: Point3D { Point3D(vector: simd_max(origin.vector, origin.vector + size.vector)) }
    public var center: Point3D { Point3D(vector: origin.vector + size.vector / 2) }
    public var minX: Double { min.x }
    public var minY: Double { min.y }
    public var minZ: Double { min.z }
    public var midX: Double { center.x }
    public var midY: Double { center.y }
    public var midZ: Double { center.z }
    public var maxX: Double { max.x }
    public var maxY: Double { max.y }
    public var maxZ: Double { max.z }
    public var cornerPoints: [Point3D] {
        let a = min, b = max
        return [a.x, b.x].flatMap { x in [a.y, b.y].flatMap { y in [a.z, b.z].map { Point3D(x: x, y: y, z: $0) } } }
    }
    public var isEmpty: Bool { size.width == 0 || size.height == 0 || size.depth == 0 }
    public var isFinite: Bool { origin.isFinite && size.isFinite }
    public var isNaN: Bool { origin.isNaN || size.isNaN }
    public var isZero: Bool { origin.isZero && size.isZero }
    public var standardized: Rect3D { Rect3D(origin: min, size: Size3D(vector: max.vector - min.vector)) }
    public var integral: Rect3D {
        let low = min.vector.rounded(.down), high = max.vector.rounded(.up)
        return Rect3D(origin: Point3D(vector: low), size: Size3D(vector: high - low))
    }
    public var description: String { "(origin: \(origin), size: \(size))" }

    public func isApproximatelyEqual(to other: Rect3D, tolerance: Double = sqrt(.ulpOfOne)) -> Bool {
        origin.isApproximatelyEqual(to: other.origin, tolerance: tolerance) && size.isApproximatelyEqual(to: other.size, tolerance: tolerance)
    }
    public func inset(by dXYZ: Size3D) -> Rect3D { Rect3D(origin: origin + dXYZ, size: size - dXYZ * 2) }
    public mutating func formInset(by dXYZ: Size3D) { self = inset(by: dXYZ) }

    public func contains(_ other: Rect3D) -> Bool { contains(point: other.min) && contains(point: other.max) }
    public func contains(point: Point3D) -> Bool {
        let a = min, b = max
        return point.x >= a.x && point.y >= a.y && point.z >= a.z && point.x <= b.x && point.y <= b.y && point.z <= b.z
    }
    public func intersects(_ other: Rect3D) -> Bool { intersection(other) != nil }
    public func intersection(_ other: Rect3D) -> Rect3D? {
        let low = simd_max(min.vector, other.min.vector), high = simd_min(max.vector, other.max.vector)
        guard low.x <= high.x, low.y <= high.y, low.z <= high.z else { return nil }
        return Rect3D(origin: Point3D(vector: low), size: Size3D(vector: high - low))
    }
    public func union(_ other: Rect3D) -> Rect3D { Rect3D(points: [min, max, other.min, other.max]) }
    public func distance(to other: Rect3D) -> Double {
        simd_length(simd_max(simd_double3.zero, simd_max(min.vector - other.max.vector, other.min.vector - max.vector)))
    }

    public func rotation(to other: Rect3D) -> Rotation3D { center.rotation(to: other.center) }
    /// The box around the turned one.
    public func rotated(by rotation: Rotation3D) -> Rect3D { Rect3D(points: cornerPoints.map { $0.rotated(by: rotation) }) }
    public func rotated(by rotation: Rotation3D, around pivot: Point3D) -> Rect3D { Rect3D(points: cornerPoints.map { $0.rotated(by: rotation, around: pivot) }) }
    public func translated(by vector: Vector3D) -> Rect3D { Rect3D(origin: origin + vector, size: size) }
    public func scaledBy(x: Double = 1, y: Double = 1, z: Double = 1) -> Rect3D { Rect3D(origin: origin, size: size.scaledBy(x: x, y: y, z: z)) }
    public func sheared(_ shear: AxisWithFactors) -> Rect3D { Rect3D(points: cornerPoints.map { Point3D(vector: shear.matrix * $0.vector) }) }
    public func _transformed(by matrix: simd_double4x4) -> Rect3D { Rect3D(points: cornerPoints.map { $0._transformed(by: matrix) }) }
}

// MARK: - Rays

public struct Ray3D: Codable, Hashable, Sendable, CustomStringConvertible, Primitive3D, Rotatable3D, Translatable3D, ProjectiveTransformable3D {
    public var origin: Point3D
    public var direction: Vector3D

    public init() { self.init(origin: .zero, direction: .zero) }
    public init(origin: Point3D = .zero, direction: Vector3D) {
        self.origin = origin
        self.direction = direction
    }
    public init(origin: simd_double3 = .zero, direction: simd_double3) { self.init(origin: Point3D(origin), direction: Vector3D(direction)) }
    public init(origin: simd_float3 = .zero, direction: simd_float3) { self.init(origin: Point3D(origin), direction: Vector3D(direction)) }

    public static let zero = Ray3D()
    public static let infinity = Ray3D(origin: .infinity, direction: .infinity)
    public var isFinite: Bool { origin.isFinite && direction.isFinite }
    public var isNaN: Bool { origin.isNaN || direction.isNaN }
    public var isZero: Bool { origin.isZero && direction.isZero }
    public var description: String { "(origin: \(origin), direction: \(direction))" }
    public func isApproximatelyEqual(to other: Ray3D, tolerance: Double = sqrt(.ulpOfOne)) -> Bool {
        origin.isApproximatelyEqual(to: other.origin, tolerance: tolerance) && direction.isApproximatelyEqual(to: other.direction, tolerance: tolerance)
    }

    public func intersects(_ rect: Rect3D) -> Bool {
        var near = 0.0, far = Double.infinity
        for side in 0..<3 {
            let start = origin.vector[side], step = direction.vector[side], low = rect.min.vector[side], high = rect.max.vector[side]
            if step == 0 {
                if start < low || start > high { return false }
                continue
            }
            let first = (low - start) / step, second = (high - start) / step
            near = Swift.max(near, Swift.min(first, second))
            far = Swift.min(far, Swift.max(first, second))
        }
        return near <= far
    }
    public func intersects(sphereOrigin: Point3D, sphereRadius: Double) -> Bool {
        let offset = sphereOrigin.vector - origin.vector, along = simd_dot(offset, direction.normalized.vector)
        let nearest = origin.vector + direction.normalized.vector * Swift.max(0, along)
        return simd_distance(nearest, sphereOrigin.vector) <= sphereRadius
    }

    public func rotated(by rotation: Rotation3D) -> Ray3D { Ray3D(origin: origin.rotated(by: rotation), direction: direction.rotated(by: rotation)) }
    public func rotated(by rotation: Rotation3D, around pivot: Point3D) -> Ray3D { Ray3D(origin: origin.rotated(by: rotation, around: pivot), direction: direction.rotated(by: rotation)) }
    public func translated(by vector: Vector3D) -> Ray3D { Ray3D(origin: origin + vector, direction: direction) }
    public func _transformed(by matrix: simd_double4x4) -> Ray3D { Ray3D(origin: origin._transformed(by: matrix), direction: direction._transformed(by: matrix)) }
}

// MARK: - Spherical coordinates

public struct SphericalCoordinates3D: Codable, Hashable, Sendable, CustomStringConvertible {
    public var radius: Double
    /// From the y-axis, which points up.
    public var inclination: Angle2D
    public var azimuth: Angle2D

    public init() { self.init(radius: 0, inclination: .zero, azimuth: .zero) }
    public init(radius: Double, inclination: Angle2D, azimuth: Angle2D) {
        self.radius = radius
        self.inclination = inclination
        self.azimuth = azimuth
    }
    public init(_ vector: simd_double3) {
        let radius = simd_length(vector)
        self.init(radius: radius, inclination: radius == 0 ? .zero : .acos(simd_clamp(vector.y / radius, -1, 1)), azimuth: .atan2(y: vector.x, x: vector.z))
    }
    public init(vector: simd_double3) { self.init(vector) }
    public init(_ vector: Vector3D) { self.init(vector.vector) }
    public init(_ point: Point3D) { self.init(point.vector) }
    public init(x: Double, y: Double, z: Double) { self.init(simd_double3(x, y, z)) }

    public var vector: simd_double3 {
        get { simd_double3(radius, inclination.radians, azimuth.radians) }
        set { (radius, inclination, azimuth) = (newValue.x, Angle2D(radians: newValue.y), Angle2D(radians: newValue.z)) }
    }
    var cartesian: simd_double3 {
        radius * simd_double3(sin(inclination) * sin(azimuth), cos(inclination), sin(inclination) * cos(azimuth))
    }
    public var description: String { "(radius: \(radius), inclination: \(inclination), azimuth: \(azimuth))" }
}
