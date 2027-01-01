import Foundation
import simd

// MARK: - Angles

extension Angle2D: @retroactive AdditiveArithmetic, @retroactive Codable, @retroactive CustomStringConvertible {
    @_disfavoredOverload
    public init<T: BinaryFloatingPoint>(degrees: T) { self.init(degrees: Double(degrees)) }
    @_disfavoredOverload
    public init<T: BinaryFloatingPoint>(radians: T) { self.init(radians: Double(radians)) }

    /// The same direction between -180 and 180 degrees.
    public var normalized: Angle2D { Angle2D(radians: remainder(radians, 2 * .pi)) }
    public func isApproximatelyEqual(to other: Angle2D, tolerance: Double = sqrt(.ulpOfOne)) -> Bool { abs(radians - other.radians) <= tolerance }
    public var description: String { "\(degrees)°" }

    public static func acos(_ x: Double) -> Angle2D { Angle2D(radians: Foundation.acos(x)) }
    public static func asin(_ x: Double) -> Angle2D { Angle2D(radians: Foundation.asin(x)) }
    public static func atan(_ x: Double) -> Angle2D { Angle2D(radians: Foundation.atan(x)) }
    public static func acosh(_ x: Double) -> Angle2D { Angle2D(radians: Foundation.acosh(x)) }
    public static func asinh(_ x: Double) -> Angle2D { Angle2D(radians: Foundation.asinh(x)) }
    public static func atanh(_ x: Double) -> Angle2D { Angle2D(radians: Foundation.atanh(x)) }
    public static func atan2(y: Double, x: Double) -> Angle2D { Angle2D(radians: Foundation.atan2(y, x)) }

    public static prefix func + (a: Angle2D) -> Angle2D { a }
    public static prefix func - (a: Angle2D) -> Angle2D { Angle2D(radians: -a.radians) }
    public static func + (a: Angle2D, b: Angle2D) -> Angle2D { Angle2D(radians: a.radians + b.radians) }
    public static func - (a: Angle2D, b: Angle2D) -> Angle2D { Angle2D(radians: a.radians - b.radians) }
    public static func += (a: inout Angle2D, b: Angle2D) { a = a + b }
    public static func -= (a: inout Angle2D, b: Angle2D) { a = a - b }
    public static func * (a: Angle2D, b: Double) -> Angle2D { Angle2D(radians: a.radians * b) }
    public static func * (a: Double, b: Angle2D) -> Angle2D { b * a }
    public static func / (a: Angle2D, b: Double) -> Angle2D { Angle2D(radians: a.radians / b) }
    public static func *= (a: inout Angle2D, b: Double) { a = a * b }
    public static func /= (a: inout Angle2D, b: Double) { a = a / b }

    public init(from decoder: any Decoder) throws { self.init(radians: try decoder.singleValueContainer().decode(Double.self)) }
    public func encode(to encoder: any Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(radians)
    }
}

public func sin(_ x: Angle2D) -> Double { Foundation.sin(x.radians) }
public func cos(_ x: Angle2D) -> Double { Foundation.cos(x.radians) }
public func tan(_ x: Angle2D) -> Double { Foundation.tan(x.radians) }
public func sinh(_ x: Angle2D) -> Double { Foundation.sinh(x.radians) }
public func cosh(_ x: Angle2D) -> Double { Foundation.cosh(x.radians) }
public func tanh(_ x: Angle2D) -> Double { Foundation.tanh(x.radians) }

// MARK: - Axes

extension RotationAxis3D: @retroactive Codable, @retroactive CustomStringConvertible {
    public init() { self.init(x: 0.0, y: 0.0, z: 0.0) }
    @_disfavoredOverload
    public init<T: BinaryFloatingPoint>(x: T, y: T, z: T) { self.init(x: Double(x), y: Double(y), z: Double(z)) }
    public init(vector: simd_double3) { self.init(x: vector.x, y: vector.y, z: vector.z) }
    public init(_ xyz: simd_double3) { self.init(vector: xyz) }
    public init(_ xyz: simd_float3) { self.init(vector: simd_double3(xyz)) }
    public init(_ xyz: Vector3D) { self.init(vector: xyz.vector) }

    public static let zero = RotationAxis3D()
    public static let xy = RotationAxis3D(x: 0.5.squareRoot(), y: 0.5.squareRoot(), z: 0)
    public static let xz = RotationAxis3D(x: 0.5.squareRoot(), y: 0, z: 0.5.squareRoot())
    public static let yz = RotationAxis3D(x: 0, y: 0.5.squareRoot(), z: 0.5.squareRoot())
    public static let xyz = RotationAxis3D(x: (1 / 3.0).squareRoot(), y: (1 / 3.0).squareRoot(), z: (1 / 3.0).squareRoot())

    public var vector: simd_double3 {
        get { simd_double3(x, y, z) }
        set { (x, y, z) = (newValue.x, newValue.y, newValue.z) }
    }
    public var description: String { "(x: \(x), y: \(y), z: \(z))" }

    public init(from decoder: any Decoder) throws { self.init(vector: try simd_double3(from: decoder)) }
    public func encode(to encoder: any Encoder) throws { try vector.encode(to: encoder) }
}

public struct Axis3D: RawRepresentable, Codable, Hashable, Sendable {
    public var rawValue: UInt32
    public init(rawValue: UInt32) { self.rawValue = rawValue }
    public init(_ rawValue: UInt32) { self.rawValue = rawValue }
    public static let x = Axis3D(1)
    public static let y = Axis3D(2)
    public static let z = Axis3D(4)

    var flip: simd_double3 { simd_double3(self == .x ? -1 : 1, self == .y ? -1 : 1, self == .z ? -1 : 1) }
}

public struct Dimension3DSet: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let x = Dimension3DSet(rawValue: 1)
    public static let y = Dimension3DSet(rawValue: 2)
    public static let z = Dimension3DSet(rawValue: 4)
    public static let all: Dimension3DSet = [.x, .y, .z]
}

public enum AxisWithFactors: Hashable, Sendable {
    case xAxis(yShearFactor: Double, zShearFactor: Double)
    case yAxis(xShearFactor: Double, zShearFactor: Double)
    case zAxis(xShearFactor: Double, yShearFactor: Double)

    /// The other two axes follow this one.
    var matrix: simd_double3x3 {
        var matrix = simd_double3x3(1)
        switch self {
        case .xAxis(let y, let z): matrix.columns.0 = simd_double3(1, y, z)
        case .yAxis(let x, let z): matrix.columns.1 = simd_double3(x, 1, z)
        case .zAxis(let x, let y): matrix.columns.2 = simd_double3(x, y, 1)
        }
        return matrix
    }
}

// MARK: - Rotations

public struct EulerAngles: Sendable {
    public struct Order: RawRepresentable, Hashable, Sendable, CustomStringConvertible {
        public var rawValue: UInt32
        public init(rawValue: UInt32) { self.rawValue = rawValue }
        public init(_ rawValue: UInt32) { self.rawValue = rawValue }
        /// Pitch, yaw, roll: about x, then y, then z.
        public static let xyz = Order(1)
        public static let zxy = Order(2)
        public static let pitchYawRoll = xyz
        public var description: String { self == .zxy ? "zxy" : "xyz" }
    }
    /// In radians.
    public var angles: simd_double3
    public var order: Order

    public init() { self.init(angles: simd_double3.zero, order: .xyz) }
    public init(angles: simd_double3, order: Order) {
        self.angles = angles
        self.order = order
    }
    public init(angles: simd_float3, order: Order) { self.init(angles: simd_double3(angles), order: order) }
    public init(x: Angle2D, y: Angle2D, z: Angle2D, order: Order) { self.init(angles: simd_double3(x.radians, y.radians, z.radians), order: order) }
    public init(_ x: Angle2D, _ y: Angle2D, _ z: Angle2D, order: Order) { self.init(x: x, y: y, z: z, order: order) }
}

extension Rotation3D: @retroactive Codable, @retroactive CustomStringConvertible, Rotatable3D {
    public enum SlerpPath: Hashable, Sendable { case shortest, longest, automatic }

    public init(axis: RotationAxis3D, angle: Angle2D) { self.init(angle: angle, axis: axis) }
    public init(_ quaternion: simd_quatf) { self.init(turn: simd_double4(quaternion.vector)) }
    public init(quaternion: simd_quatf) { self.init(quaternion) }
    public init(eulerAngles: EulerAngles) {
        let x = Rotation3D(angle: Angle2D(radians: eulerAngles.angles.x), axis: .x)
        let y = Rotation3D(angle: Angle2D(radians: eulerAngles.angles.y), axis: .y)
        let z = Rotation3D(angle: Angle2D(radians: eulerAngles.angles.z), axis: .z)
        self = eulerAngles.order == .zxy ? y * x * z : z * y * x
    }
    /// The rotation that turns the z-axis toward `forward`.
    public init(forward: Vector3D) { self = Vector3D.forward.rotation(to: forward) }
    public init(forward: Vector3D, up: Vector3D) {
        let z = forward.normalized, x = up.cross(z).normalized
        guard !z.isZero, !x.isZero else { self.init(forward: forward); return }
        self.init(turning: simd_double3x3(x.vector, z.cross(x).vector, z.vector))
    }
    public init(position: Point3D = Point3D(x: 0, y: 0, z: 0), target: Point3D, up: Vector3D = Vector3D(x: 0, y: 1, z: 0)) { self.init(forward: target - position, up: up) }
    public init(eye: Point3D, target: Point3D, up: Vector3D = Vector3D(x: 0, y: 1, z: 0)) { self.init(position: eye, target: target, up: up) }

    public static let zero = Rotation3D.identity
    /// The imaginary part of the quaternion, then its real part.
    public var vector: simd_double4 {
        get {
            let length = simd_length(axis.vector)
            guard length > 0 else { return simd_double4(0, 0, 0, 1) }
            return simd_double4(axis.vector / length * Foundation.sin(angle.radians / 2), Foundation.cos(angle.radians / 2))
        }
        set { self = Rotation3D(turn: newValue) }
    }
    public var isIdentity: Bool { isApproximatelyEqual(to: .identity, tolerance: 0) }
    public var inverse: Rotation3D { Rotation3D(angle: -angle, axis: axis) }
    public var description: String { "(angle: \(angle), axis: \(axis))" }
    public func isApproximatelyEqual(to other: Rotation3D, tolerance: Double = sqrt(.ulpOfOne)) -> Bool {
        // A quaternion and its opposite are one rotation.
        min(simd_length(vector - other.vector), simd_length(vector + other.vector)) <= tolerance
    }

    public func rotated(by rotation: Rotation3D) -> Rotation3D { rotation * self }
    public func eulerAngles(order: EulerAngles.Order) -> EulerAngles {
        let m = turning
        func limited(_ x: Double) -> Double { simd_clamp(x, -1, 1) }
        if order == .zxy {
            let x = asin(limited(-m.columns.2.y)), level = abs(m.columns.2.y) < 0.9999999
            let y = level ? atan2(m.columns.2.x, m.columns.2.z) : atan2(-m.columns.0.z, m.columns.0.x)
            return EulerAngles(angles: simd_double3(x, y, level ? atan2(m.columns.0.y, m.columns.1.y) : 0), order: order)
        }
        let y = asin(limited(-m.columns.0.z)), level = abs(m.columns.0.z) < 0.9999999
        let x = level ? atan2(m.columns.1.z, m.columns.2.z) : atan2(-m.columns.2.y, m.columns.1.y)
        return EulerAngles(angles: simd_double3(x, y, level ? atan2(m.columns.0.y, m.columns.0.x) : 0), order: order)
    }

    public static func * (a: Rotation3D, b: Rotation3D) -> Rotation3D {
        let p = a.vector, q = b.vector, pv = simd_double3(p.x, p.y, p.z), qv = simd_double3(q.x, q.y, q.z)
        return Rotation3D(turn: simd_double4(p.w * qv + q.w * pv + simd_cross(pv, qv), p.w * q.w - simd_dot(pv, qv)))
    }
    public static func *= (a: inout Rotation3D, b: Rotation3D) { a = a * b }
    public static func * (a: Rotation3D, b: Double) -> Rotation3D { slerp(from: .identity, to: a, t: b) }
    public static func * (a: Double, b: Rotation3D) -> Rotation3D { b * a }

    public static func slerp(from: Rotation3D, to: Rotation3D, t: Double, along path: SlerpPath = .shortest) -> Rotation3D {
        let start = from.vector
        var end = to.vector
        let near = simd_dot(start, end) >= 0
        if (path == .shortest && !near) || (path == .longest && near) { end = -end }
        let angle = acos(simd_clamp(simd_dot(start, end), -1, 1)), sine = Foundation.sin(angle)
        if abs(sine) < 1e-9 { return Rotation3D(turn: start + (end - start) * t) }
        return Rotation3D(turn: (start * Foundation.sin((1 - t) * angle) + end * Foundation.sin(t * angle)) / sine)
    }
    /// A smooth way through the middle two of four rotations.
    public static func spline(leftEndpoint r0: Rotation3D, from r1: Rotation3D, to r2: Rotation3D, rightEndpoint r3: Rotation3D, t: Double) -> Rotation3D {
        func logarithm(_ r: Rotation3D) -> simd_double3 { r.short.axis.vector * r.short.angle.radians }
        func turn(_ v: simd_double3) -> Rotation3D { simd_length(v) == 0 ? .identity : Rotation3D(angle: Angle2D(radians: simd_length(v)), axis: RotationAxis3D(simd_normalize(v))) }
        func control(_ before: Rotation3D, _ at: Rotation3D, _ after: Rotation3D) -> Rotation3D {
            at * turn((logarithm(at.inverse * after) + logarithm(at.inverse * before)) / -4)
        }
        return slerp(from: slerp(from: r1, to: r2, t: t), to: slerp(from: control(r0, r1, r2), to: control(r1, r2, r3), t: t), t: 2 * t * (1 - t))
    }

    public func twist(twistAxis: RotationAxis3D) -> Rotation3D {
        let v = vector, along = simd_dot(simd_double3(v.x, v.y, v.z), simd_normalize(twistAxis.vector)) * simd_normalize(twistAxis.vector)
        let turn = simd_double4(along, v.w)
        return simd_length(turn) < 1e-12 ? .identity : Rotation3D(turn: turn)
    }
    public func swing(twistAxis: RotationAxis3D) -> Rotation3D { self * twist(twistAxis: twistAxis).inverse }
    public func swingTwist(twistAxis: RotationAxis3D) -> (swing: Rotation3D, twist: Rotation3D) { (swing(twistAxis: twistAxis), twist(twistAxis: twistAxis)) }

    public init(from decoder: any Decoder) throws { self.init(turn: try simd_double4(from: decoder)) }
    public func encode(to encoder: any Encoder) throws { try vector.encode(to: encoder) }

    // MARK: Calculating

    init(turn: simd_double4) {
        let length = simd_length(turn)
        guard length > 0 else { self = .identity; return }
        let q = turn / length, imaginary = simd_double3(q.x, q.y, q.z), sine = simd_length(imaginary)
        guard sine > 1e-15 else { self = .identity; return }
        self.init(angle: Angle2D(radians: 2 * Foundation.atan2(sine, q.w)), axis: RotationAxis3D(vector: imaginary / sine))
    }
    init(turning m: simd_double3x3) {
        let (a, b, c) = m.columns
        let w = 1 + a.x + b.y + c.z, x = 1 + a.x - b.y - c.z, y = 1 - a.x + b.y - c.z, z = 1 - a.x - b.y + c.z
        switch max(w, x, y, z) {
        case w: self.init(turn: simd_double4(b.z - c.y, c.x - a.z, a.y - b.x, w))
        case x: self.init(turn: simd_double4(x, a.y + b.x, c.x + a.z, b.z - c.y))
        case y: self.init(turn: simd_double4(a.y + b.x, y, b.z + c.y, c.x - a.z))
        default: self.init(turn: simd_double4(c.x + a.z, b.z + c.y, z, a.y - b.x))
        }
    }
    func turned(_ v: simd_double3) -> simd_double3 {
        let q = vector, u = simd_double3(q.x, q.y, q.z), t = 2 * simd_cross(u, v)
        return v + q.w * t + simd_cross(u, t)
    }
    var turning: simd_double3x3 { simd_double3x3(turned(simd_double3(1, 0, 0)), turned(simd_double3(0, 1, 0)), turned(simd_double3(0, 0, 1))) }
    /// The same rotation by at most half a turn.
    private var short: Rotation3D { vector.w < 0 ? Rotation3D(turn: -vector) : self }
}
