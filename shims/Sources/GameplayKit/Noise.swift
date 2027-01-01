import Foundation
import SpriteKit
import UIKit
import simd

// MARK: - Sources

/// Gives a value of about -1 to 1 for each place in space, always the same one for the same seed.
open class GKNoiseSource: NSObject {
    func value(at place: SIMD3<Double>) -> Double { 0 }
}

/// A number for a point of the grid that looks random but isn't.
private func scramble(_ x: Int64, _ y: Int64, _ z: Int64, _ seed: Int32) -> UInt64 {
    var hash = UInt64(bitPattern: x &* 73_856_093 ^ y &* 19_349_663 ^ z &* 83_492_791 ^ Int64(seed) &* 1_013_904_223)
    hash = (hash ^ (hash >> 30)) &* 0xBF58_476D_1CE4_E5B9
    hash = (hash ^ (hash >> 27)) &* 0x94D0_49BB_1331_11EB
    return hash ^ (hash >> 31)
}
private func whole(_ x: Double) -> Int64 { x.isFinite ? Int64(max(-1e15, min(1e15, x.rounded(.down)))) : 0 }

/// Perlin's noise: a slope at each point of the grid, and a smooth way between them.
private func smooth(_ x: Double, _ y: Double, _ z: Double, _ seed: Int32) -> Double {
    let left = whole(x), top = whole(y), front = whole(z)
    let a = x - Double(left), b = y - Double(top), c = z - Double(front)
    let u = ease(a), v = ease(b), w = ease(c)
    func row(_ dy: Int64, _ dz: Int64) -> Double {
        let y = b - Double(dy), z = c - Double(dz)
        let first = slope(scramble(left, top &+ dy, front &+ dz, seed), a, y, z), second = slope(scramble(left &+ 1, top &+ dy, front &+ dz, seed), a - 1, y, z)
        return first + (second - first) * u
    }
    func layer(_ dz: Int64) -> Double {
        let first = row(0, dz)
        return first + (row(1, dz) - first) * v
    }
    let near = layer(0)
    // Most maps are cut through a layer of the grid, where the next layer doesn't count.
    if w == 0 { return near }
    return near + (layer(1) - near) * w
}
private func ease(_ t: Double) -> Double { t * t * t * (t * (t * 6 - 15) + 10) }
private func slope(_ hash: UInt64, _ x: Double, _ y: Double, _ z: Double) -> Double {
    switch UInt32(truncatingIfNeeded: hash) % 12 {
    case 0: x + y
    case 1: -x + y
    case 2: x - y
    case 3: -x - y
    case 4: x + z
    case 5: -x + z
    case 6: x - z
    case 7: -x - z
    case 8: y + z
    case 9: -y + z
    case 10: y - z
    default: -y - z
    }
}

open class GKCoherentNoiseSource: GKNoiseSource {
    open var frequency: Double
    open var octaveCount: Int
    open var lacunarity: Double
    open var seed: Int32
    fileprivate init(_ frequency: Double, _ octaveCount: Int, _ lacunarity: Double, _ seed: Int32) {
        self.frequency = frequency
        self.octaveCount = octaveCount
        self.lacunarity = lacunarity
        self.seed = seed
    }
    /// The noise at each finer step.
    fileprivate func octaves(_ place: SIMD3<Double>, _ use: (Double) -> Void) {
        var step = frequency
        for octave in 0..<Int32(clamping: max(1, min(octaveCount, 30))) {
            use(smooth(place.x * step, place.y * step, place.z * step, seed &+ octave))
            step *= lacunarity
        }
    }
}

open class GKPerlinNoiseSource: GKCoherentNoiseSource {
    open var persistence: Double
    public init(frequency: Double, octaveCount: Int, persistence: Double, lacunarity: Double, seed: Int32) {
        self.persistence = persistence
        super.init(frequency, octaveCount, lacunarity, seed)
    }
    public convenience init() { self.init(frequency: 1, octaveCount: 6, persistence: 0.5, lacunarity: 2, seed: 0) }
    override func value(at place: SIMD3<Double>) -> Double {
        var sum = 0.0, strength = 1.0
        octaves(place) {
            sum += $0 * strength
            strength *= persistence
        }
        return sum
    }
}

open class GKBillowNoiseSource: GKCoherentNoiseSource {
    open var persistence: Double
    public init(frequency: Double, octaveCount: Int, persistence: Double, lacunarity: Double, seed: Int32) {
        self.persistence = persistence
        super.init(frequency, octaveCount, lacunarity, seed)
    }
    public convenience init() { self.init(frequency: 1, octaveCount: 6, persistence: 0.5, lacunarity: 2, seed: 0) }
    override func value(at place: SIMD3<Double>) -> Double {
        var sum = 0.5, strength = 1.0
        octaves(place) {
            sum += (2 * abs($0) - 1) * strength
            strength *= persistence
        }
        return sum
    }
}

open class GKRidgedNoiseSource: GKCoherentNoiseSource {
    public init(frequency: Double, octaveCount: Int, lacunarity: Double, seed: Int32) { super.init(frequency, octaveCount, lacunarity, seed) }
    public convenience init() { self.init(frequency: 1, octaveCount: 6, lacunarity: 2, seed: 0) }
    override func value(at place: SIMD3<Double>) -> Double {
        var sum = 0.0, weight = 1.0, strength = 1.0
        octaves(place) {
            var ridge = 1 - abs($0)
            ridge *= ridge * weight
            weight = max(0, min(1, ridge * 2))
            sum += ridge * strength
            strength /= max(lacunarity, 1e-9)
        }
        return sum * 1.25 - 1
    }
}

open class GKVoronoiNoiseSource: GKNoiseSource {
    open var frequency: Double
    open var displacement: Double
    open var isDistanceEnabled: Bool
    open var seed: Int32
    public required init(frequency: Double, displacement: Double, distanceEnabled: Bool, seed: Int32) {
        self.frequency = frequency
        self.displacement = displacement
        isDistanceEnabled = distanceEnabled
        self.seed = seed
    }
    public convenience override init() { self.init(frequency: 1, displacement: 1, distanceEnabled: false, seed: 0) }
    open class func voronoiNoise(withFrequency frequency: Double, displacement: Double, distanceEnabled: Bool, seed: Int32) -> Self {
        Self(frequency: frequency, displacement: displacement, distanceEnabled: distanceEnabled, seed: seed)
    }
    override func value(at place: SIMD3<Double>) -> Double {
        let place = place * frequency, x = whole(place.x), y = whole(place.y), z = whole(place.z)
        var least = Double.infinity, cell: UInt64 = 0
        for dz in Int64(-1)...1 {
            for dy in Int64(-1)...1 {
                for dx in Int64(-1)...1 {
                    let hash = scramble(x &+ dx, y &+ dy, z &+ dz, seed)
                    let center = SIMD3(Double(x + dx), Double(y + dy), Double(z + dz)) + SIMD3(Double(hash & 0xFFFF), Double(hash >> 16 & 0xFFFF), Double(hash >> 32 & 0xFFFF)) / 65535
                    let distance = simd_length_squared(center - place)
                    if distance < least { (least, cell) = (distance, hash) }
                }
            }
        }
        let own = displacement * (Double(cell >> 48) / 32767.5 - 1)
        return isDistanceEnabled ? own + least.squareRoot() * 3.0.squareRoot() - 1 : own
    }
}

open class GKConstantNoiseSource: GKNoiseSource {
    open var value: Double
    public required init(value: Double) { self.value = value }
    open class func constantNoise(withValue value: Double) -> Self { Self(value: value) }
    override func value(at place: SIMD3<Double>) -> Double { value }
}

open class GKCheckerboardNoiseSource: GKNoiseSource {
    open var squareSize: Double
    public required init(squareSize: Double) { self.squareSize = squareSize }
    open class func checkerboardNoise(withSquareSize squareSize: Double) -> Self { Self(squareSize: squareSize) }
    override func value(at place: SIMD3<Double>) -> Double {
        let place = place / (squareSize == 0 ? 1 : squareSize)
        return (whole(place.x) ^ whole(place.y) ^ whole(place.z)) & 1 == 0 ? 1 : -1
    }
}

/// Rings around a line or a point, from 1 on a ring to -1 between two.
private func rings(_ distance: Double) -> Double {
    let inside = distance - distance.rounded(.down)
    return 1 - min(inside, 1 - inside) * 4
}

open class GKCylindersNoiseSource: GKNoiseSource {
    open var frequency: Double
    public required init(frequency: Double) { self.frequency = frequency }
    open class func cylindersNoise(withFrequency frequency: Double) -> Self { Self(frequency: frequency) }
    // The cylinders stand on the plane that a noise map shows.
    override func value(at place: SIMD3<Double>) -> Double { rings(simd_length(SIMD2(place.x, place.y) * frequency)) }
}

open class GKSpheresNoiseSource: GKNoiseSource {
    open var frequency: Double
    public required init(frequency: Double) { self.frequency = frequency }
    open class func spheresNoise(withFrequency frequency: Double) -> Self { Self(frequency: frequency) }
    override func value(at place: SIMD3<Double>) -> Double { rings(simd_length(place * frequency)) }
}

// MARK: - Noise

open class GKNoise: NSObject {
    /// Values in between get a color in between.
    open var gradientColors: [NSNumber: UIColor]
    fileprivate var field: (SIMD3<Double>) -> Double

    public init(_ noiseSource: GKNoiseSource, gradientColors: [NSNumber: UIColor]) {
        field = { noiseSource.value(at: $0) }
        self.gradientColors = gradientColors
    }
    public convenience init(noiseSource: GKNoiseSource, gradientColors: [NSNumber: UIColor]) { self.init(noiseSource, gradientColors: gradientColors) }
    public convenience init(_ noiseSource: GKNoiseSource) { self.init(noiseSource, gradientColors: [-1: .black, 1: .white]) }
    public convenience init(noiseSource: GKNoiseSource) { self.init(noiseSource) }
    public convenience override init() { self.init(GKConstantNoiseSource(value: 0)) }

    /// Shows the first noise where the last one is low, and the others as it gets higher.
    public convenience init(componentNoises noises: [GKNoise], selectionNoise: GKNoise) {
        let steps = max(noises.count, 1)
        self.init(componentNoises: noises, selectionNoise: selectionNoise, componentBoundaries: (1..<max(steps, 2)).map { NSNumber(value: -1 + 2 * Double($0) / Double(steps)) }, boundaryBlendDistances: [])
    }
    public convenience init(componentNoises noises: [GKNoise], selectionNoise: GKNoise, componentBoundaries: [NSNumber], boundaryBlendDistances blendDistances: [NSNumber]) {
        self.init()
        guard !noises.isEmpty else { return }
        let fields = noises.map(\.field), select = selectionNoise.field, limits = componentBoundaries.prefix(noises.count - 1).map(\.doubleValue), blends = blendDistances.map(\.doubleValue)
        field = { place in
            let choice = select(place)
            for (at, limit) in limits.enumerated() {
                let blend = at < blends.count ? abs(blends[at]) : 0
                if blend > 0, abs(choice - limit) < blend {
                    let part = (choice - limit + blend) / (2 * blend), eased = part * part * (3 - 2 * part)
                    return fields[at](place) * (1 - eased) + fields[at + 1](place) * eased
                }
                if choice < limit { return fields[at](place) }
            }
            return fields[limits.count](place)
        }
    }

    private func change(_ change: @escaping (Double) -> Double) { field = { [field] in change(field($0)) } }
    private func combine(_ noise: GKNoise, _ change: @escaping (Double, Double) -> Double) { field = { [field, other = noise.field] in change(field($0), other($0)) } }

    open func add(_ noise: GKNoise) { combine(noise, +) }
    open func multiply(_ noise: GKNoise) { combine(noise, *) }
    open func minimum(_ noise: GKNoise) { combine(noise) { min($0, $1) } }
    open func maximum(_ noise: GKNoise) { combine(noise) { max($0, $1) } }
    open func raiseToPower(_ power: Double) { change { Self.power($0, power) } }
    open func raiseToPower(_ noise: GKNoise) { combine(noise, Self.power) }
    // A negative number to a broken power is no number.
    private static func power(_ value: Double, _ power: Double) -> Double {
        let result = pow(value, power)
        return result.isFinite ? result : -pow(abs(value), power)
    }
    open func applyAbsoluteValue() { change { abs($0) } }
    open func invert() { change { -$0 } }
    open func clamp(lowerBound: Double, upperBound: Double) { change { max(lowerBound, min(upperBound, $0)) } }

    open func applyTurbulence(frequency: Double, power: Double, roughness: Int32, seed: Int32) {
        let shifts = (0..<Int32(3)).map { GKPerlinNoiseSource(frequency: frequency, octaveCount: Int(max(1, roughness)), persistence: 0.5, lacunarity: 2, seed: seed &+ $0) }
        field = { [field] place in
            // Moved from the points of the grid, where Perlin's noise is always 0.
            let from = place + SIMD3(0.19, 0.41, 0.73)
            return field(place + SIMD3(shifts[0].value(at: from), shifts[1].value(at: from), shifts[2].value(at: from)) * power)
        }
    }
    open func displaceWithNoises(x xDisplacementNoise: GKNoise, y yDisplacementNoise: GKNoise, z zDisplacementNoise: GKNoise) {
        field = { [field, x = xDisplacementNoise.field, y = yDisplacementNoise.field, z = zDisplacementNoise.field] in field($0 + SIMD3(x($0), y($0), z($0))) }
    }
    open func move(by delta: SIMD3<Double>) { field = { [field] in field($0 + delta) } }
    open func scale(by factor: SIMD3<Double>) { field = { [field] in field($0 * factor) } }
    open func rotate(by radians: SIMD3<Double>) {
        let c = SIMD3(cos(radians.x), cos(radians.y), cos(radians.z)), s = SIMD3(sin(radians.x), sin(radians.y), sin(radians.z))
        field = { [field] place in
            var p = place
            p = SIMD3(p.x, p.y * c.x - p.z * s.x, p.y * s.x + p.z * c.x)
            p = SIMD3(p.x * c.y + p.z * s.y, p.y, p.z * c.y - p.x * s.y)
            return field(SIMD3(p.x * c.z - p.y * s.z, p.x * s.z + p.y * c.z, p.z))
        }
    }

    open func remapValues(toCurveWithControlPoints controlPoints: [NSNumber: NSNumber]) {
        let points = controlPoints.map { ($0.key.doubleValue, $0.value.doubleValue) }.sorted { $0.0 < $1.0 }
        guard points.count > 1 else { return }
        change { value in
            guard let next = points.firstIndex(where: { $0.0 > value }) else { return points[points.count - 1].1 }
            guard next > 0 else { return points[0].1 }
            let (a, b) = (points[next - 1], points[next]), before = points[max(next - 2, 0)], after = points[min(next + 1, points.count - 1)]
            let t = (value - a.0) / (b.0 - a.0), width = b.0 - a.0
            // A curve through the points, with the slope at each one taken from its neighbors.
            let from = b.0 == before.0 ? 0 : (b.1 - before.1) / (b.0 - before.0) * width, to = after.0 == a.0 ? 0 : (after.1 - a.1) / (after.0 - a.0) * width
            return (2 * t * t * t - 3 * t * t + 1) * a.1 + (t * t * t - 2 * t * t + t) * from + (3 * t * t - 2 * t * t * t) * b.1 + (t * t * t - t * t) * to
        }
    }
    open func remapValues(toTerracesWithPeaks peakInputValues: [NSNumber], terracesInverted inverted: Bool) {
        let peaks = peakInputValues.map(\.doubleValue).sorted()
        guard peaks.count > 1 else { return }
        change { value in
            guard let next = peaks.firstIndex(where: { $0 > value }) else { return peaks[peaks.count - 1] }
            guard next > 0 else { return peaks[0] }
            let part = (value - peaks[next - 1]) / (peaks[next] - peaks[next - 1])
            return peaks[next - 1] + (peaks[next] - peaks[next - 1]) * (inverted ? 1 - (1 - part) * (1 - part) : part * part)
        }
    }

    open func value(atPosition position: SIMD2<Float>) -> Float { Float(field(SIMD3(Double(position.x), Double(position.y), 0))) }
    fileprivate var colors: [(value: Float, color: SIMD4<Float>)] {
        gradientColors.map { key, color in
            var (red, green, blue, alpha) = (CGFloat(0), CGFloat(0), CGFloat(0), CGFloat(0))
            color.getRed(&red, green: &green, blue: &blue, alpha: &alpha)
            return (key.floatValue, SIMD4(Float(red), Float(green), Float(blue), Float(alpha)))
        }.sorted { $0.value < $1.value }
    }
}

// MARK: - Maps

open class GKNoiseMap: NSObject {
    open private(set) var size: SIMD2<Double>
    open private(set) var origin: SIMD2<Double>
    open private(set) var sampleCount: SIMD2<Int32>
    open private(set) var isSeamless: Bool
    private var values: [Float] = []
    fileprivate let colors: [(value: Float, color: SIMD4<Float>)]

    public init(_ noise: GKNoise, size: SIMD2<Double>, origin: SIMD2<Double>, sampleCount: SIMD2<Int32>, seamless: Bool) {
        self.size = size
        self.origin = origin
        self.sampleCount = SIMD2(max(1, sampleCount.x), max(1, sampleCount.y))
        isSeamless = seamless
        colors = noise.colors
        super.init()
        let field = noise.field, steps = SIMD2(Double(self.sampleCount.x), Double(self.sampleCount.y))
        values.reserveCapacity(Int(self.sampleCount.x) * Int(self.sampleCount.y))
        for y in 0..<self.sampleCount.y {
            for x in 0..<self.sampleCount.x {
                let part = SIMD2(Double(x), Double(y)) / steps, place = origin + part * size
                func at(_ dx: Double, _ dy: Double) -> Double { field(SIMD3(place.x + dx * size.x, place.y + dy * size.y, 0)) }
                guard seamless else {
                    values.append(Float(at(0, 0)))
                    continue
                }
                // Each side becomes what is beyond the opposite one.
                let near = at(0, 0) * part.x + at(1, 0) * (1 - part.x), far = at(0, 1) * part.x + at(1, 1) * (1 - part.x)
                values.append(Float(near * part.y + far * (1 - part.y)))
            }
        }
    }
    public convenience init(noise: GKNoise, size: SIMD2<Double>, origin: SIMD2<Double>, sampleCount: SIMD2<Int32>, seamless: Bool) {
        self.init(noise, size: size, origin: origin, sampleCount: sampleCount, seamless: seamless)
    }
    public convenience init(_ noise: GKNoise) { self.init(noise, size: SIMD2(1, 1), origin: .zero, sampleCount: SIMD2(100, 100), seamless: false) }
    public convenience init(noise: GKNoise) { self.init(noise) }
    public convenience override init() { self.init(GKNoise()) }

    private func place(_ position: SIMD2<Int32>) -> Int {
        Int(max(0, min(position.y, sampleCount.y - 1))) * Int(sampleCount.x) + Int(max(0, min(position.x, sampleCount.x - 1)))
    }
    open func value(at position: SIMD2<Int32>) -> Float { values[place(position)] }
    open func setValue(_ value: Float, at position: SIMD2<Int32>) { values[place(position)] = value }
    open func interpolatedValue(at position: SIMD2<Float>) -> Float {
        let last = SIMD2(Double(sampleCount.x - 1), Double(sampleCount.y - 1))
        func sample(_ value: Double, _ start: Double, _ size: Double, _ count: Int32, _ last: Double) -> Double { size == 0 ? 0 : max(0, min(last, (value - start) / size * Double(count))) }
        let x = sample(Double(position.x), origin.x, size.x, sampleCount.x, last.x), y = sample(Double(position.y), origin.y, size.y, sampleCount.y, last.y)
        let (left, top) = (Int32(x), Int32(y)), (across, down) = (Float(x - x.rounded(.down)), Float(y - y.rounded(.down)))
        let upper = value(at: SIMD2(left, top)) * (1 - across) + value(at: SIMD2(left + 1, top)) * across
        let lower = value(at: SIMD2(left, top + 1)) * (1 - across) + value(at: SIMD2(left + 1, top + 1)) * across
        return upper * (1 - down) + lower * down
    }

    fileprivate func color(of value: Float) -> SIMD4<Float> {
        guard let first = colors.first, let last = colors.last else { return SIMD4(SIMD3(repeating: max(0, min(1, (value + 1) / 2))), 1) }
        guard let next = colors.firstIndex(where: { $0.value > value }) else { return last.color }
        guard next > 0 else { return first.color }
        let (a, b) = (colors[next - 1], colors[next])
        return a.color + (b.color - a.color) * ((value - a.value) / (b.value - a.value))
    }
}

extension SKTexture {
    /// The noise as a picture, one pixel for each value, in the colors of the noise.
    public convenience init(noiseMap: GKNoiseMap) {
        let width = Int(noiseMap.sampleCount.x), height = Int(noiseMap.sampleCount.y)
        var pixels = Data(capacity: width * height * 4)
        // The map begins at the bottom, a picture at the top.
        for y in (0..<Int32(height)).reversed() {
            for x in 0..<Int32(width) {
                let color = noiseMap.color(of: noiseMap.value(at: SIMD2(x, y))), alpha = max(0, min(1, color.w))
                pixels.append(contentsOf: [color.x, color.y, color.z].map { UInt8(max(0, min(1, $0)) * alpha * 255) } + [UInt8(alpha * 255)])
            }
        }
        let picture = CGDataProvider(data: pixels).flatMap {
            CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
                    bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: $0, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
        }
        let size = CGSize(width: width, height: height), format = UIGraphicsImageRendererFormat()
        format.scale = 1
        self.init(image: UIGraphicsImageRenderer(size: size, format: format).image { context in
            guard let picture else { return }
            context.cgContext.translateBy(x: 0, y: size.height)
            context.cgContext.scaleBy(x: 1, y: -1)
            context.cgContext.draw(picture, in: CGRect(origin: .zero, size: size))
        })
    }
}
