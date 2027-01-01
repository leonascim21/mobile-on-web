import Foundation

public protocol GKRandom: AnyObject {
    func nextInt() -> Int
    func nextInt(upperBound: Int) -> Int
    func nextUniform() -> Float
    func nextBool() -> Bool
}

// MARK: - Sources

/// Any number is as likely as another. This one starts anywhere; the others start from their seed.
open class GKRandomSource: NSObject, GKRandom, NSCopying, NSSecureCoding {
    private nonisolated(unsafe) static let shared = GKRandomSource()
    open class func sharedRandom() -> GKRandomSource { shared }

    public override init() { super.init() }
    public required init?(coder: NSCoder) { super.init() }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    open func copy(with zone: NSZone? = nil) -> Any { GKRandomSource() }

    func next() -> UInt64 { UInt64.random(in: .min ... .max) }

    open func nextInt() -> Int { Int(Int32(truncatingIfNeeded: next() >> 32)) }
    open func nextInt(upperBound: Int) -> Int {
        guard upperBound > 1 else { return 0 }
        let bound = UInt64(upperBound), fair = UInt64.max - UInt64.max % bound
        while true {
            let value = next()
            if value < fair { return Int((value / 7) % bound) }
        }
    }
    open func nextUniform() -> Float { Float(next() >> 40) / Float(0xFFFFFF) }
    open func nextBool() -> Bool { next() >> 63 == 1 }

    open func arrayByShufflingObjects(in array: [Any]) -> [Any] {
        var shuffled = array
        for last in stride(from: shuffled.count - 1, to: 0, by: -1) { shuffled.swapAt(last, nextInt(upperBound: last + 1)) }
        return shuffled
    }
}

open class GKARC4RandomSource: GKRandomSource {
    open var seed: Data { didSet { start() } }
    private var table: [UInt8] = [], i: UInt8 = 0, j: UInt8 = 0

    public convenience override init() { self.init(seed: Data((0..<16).map { _ in UInt8.random(in: 0...255) })) }
    public init(seed: Data) {
        self.seed = seed
        super.init()
        start()
    }
    public required init?(coder: NSCoder) {
        seed = Data([1])
        super.init(coder: coder)
        start()
    }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKARC4RandomSource(seed: seed)
        (copy.table, copy.i, copy.j) = (table, i, j)
        return copy
    }

    private func start() {
        let key = seed.isEmpty ? [0] : [UInt8](seed)
        table = Array(0...255)
        (i, j) = (0, 0)
        var place: UInt8 = 0
        for at in 0..<256 {
            place = place &+ table[at] &+ key[at % key.count]
            table.swapAt(at, Int(place))
        }
    }
    private func byte() -> UInt8 {
        i &+= 1
        j &+= table[Int(i)]
        table.swapAt(Int(i), Int(j))
        return table[Int(table[Int(i)] &+ table[Int(j)])]
    }
    override func next() -> UInt64 { (0..<8).reduce(0) { value, _ in value << 8 | UInt64(byte()) } }
    open func dropValues(_ count: Int) { for _ in 0..<max(0, count) { _ = byte() } }
}

open class GKLinearCongruentialRandomSource: GKRandomSource {
    open var seed: UInt64 { didSet { state = seed } }
    private var state: UInt64

    public convenience override init() { self.init(seed: .random(in: .min ... .max)) }
    public init(seed: UInt64) {
        self.seed = seed
        state = seed
        super.init()
    }
    public required init?(coder: NSCoder) {
        (seed, state) = (0, 0)
        super.init(coder: coder)
    }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKLinearCongruentialRandomSource(seed: seed)
        copy.state = state
        return copy
    }
    override func next() -> UInt64 {
        // The low bits of such a generator repeat soon, so the high halves of two numbers are used.
        func half() -> UInt64 {
            state = state &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
            return state >> 32
        }
        return half() << 32 | half()
    }
}

/// The 64-bit Mersenne Twister, MT19937-64.
open class GKMersenneTwisterRandomSource: GKRandomSource {
    open var seed: UInt64 { didSet { start() } }
    private var state: [UInt64] = [], at = 312

    public convenience override init() { self.init(seed: .random(in: .min ... .max)) }
    public init(seed: UInt64) {
        self.seed = seed
        super.init()
        start()
    }
    public required init?(coder: NSCoder) {
        seed = 0
        super.init(coder: coder)
        start()
    }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKMersenneTwisterRandomSource(seed: seed)
        (copy.state, copy.at) = (state, at)
        return copy
    }

    private func start() {
        state = [seed]
        for index in 1..<312 { state.append(6_364_136_223_846_793_005 &* (state[index - 1] ^ (state[index - 1] >> 62)) &+ UInt64(index)) }
        at = 312
    }
    override func next() -> UInt64 {
        if at == 312 {
            for index in 0..<312 {
                let x = (state[index] & 0xFFFF_FFFF_8000_0000) | (state[(index + 1) % 312] & 0x7FFF_FFFF)
                state[index] = state[(index + 156) % 312] ^ (x >> 1) ^ (x & 1 == 0 ? 0 : 0xB502_6F5A_A966_19E9)
            }
            at = 0
        }
        var x = state[at]
        at += 1
        x ^= (x >> 29) & 0x5555_5555_5555_5555
        x ^= (x << 17) & 0x71D6_7FFF_EDA6_0000
        x ^= (x << 37) & 0xFFF7_EEE0_0000_0000
        return x ^ (x >> 43)
    }
}

// MARK: - Distributions

/// A die: numbers between two others, which are possible too.
open class GKRandomDistribution: NSObject, GKRandom {
    open private(set) var lowestValue: Int
    open private(set) var highestValue: Int
    let source: any GKRandom

    public required init(randomSource source: any GKRandom, lowestValue lowestInclusive: Int, highestValue highestInclusive: Int) {
        self.source = source
        lowestValue = min(lowestInclusive, highestInclusive)
        highestValue = max(lowestInclusive, highestInclusive)
    }
    public convenience init(lowestValue lowestInclusive: Int, highestValue highestInclusive: Int) {
        self.init(randomSource: GKARC4RandomSource(), lowestValue: lowestInclusive, highestValue: highestInclusive)
    }
    public convenience init(forDieWithSideCount sideCount: Int) { self.init(lowestValue: 1, highestValue: sideCount) }
    open class func d6() -> Self { Self(randomSource: GKARC4RandomSource(), lowestValue: 1, highestValue: 6) }
    open class func d20() -> Self { Self(randomSource: GKARC4RandomSource(), lowestValue: 1, highestValue: 20) }

    open var numberOfPossibleOutcomes: Int { highestValue &- lowestValue &+ 1 }

    open func nextInt() -> Int { draw(under: numberOfPossibleOutcomes) }
    open func nextInt(upperBound: Int) -> Int {
        guard upperBound <= highestValue else { return nextInt() }
        return draw(under: max(1, upperBound - lowestValue))
    }
    open func nextUniform() -> Float { highestValue == 0 ? 0 : Float(nextInt()) / Float(highestValue) }
    open func nextBool() -> Bool { source.nextBool() }

    fileprivate func draw(under count: Int) -> Int { lowestValue &+ source.nextInt(upperBound: count) }
}

/// Numbers near the middle come more often.
open class GKGaussianDistribution: GKRandomDistribution {
    open private(set) var mean: Float
    open private(set) var deviation: Float

    public required init(randomSource source: any GKRandom, lowestValue lowestInclusive: Int, highestValue highestInclusive: Int) {
        mean = (Float(lowestInclusive) + Float(highestInclusive)) / 2
        deviation = abs(Float(highestInclusive) - Float(lowestInclusive)) / 6
        super.init(randomSource: source, lowestValue: lowestInclusive, highestValue: highestInclusive)
    }
    public init(randomSource source: any GKRandom, mean: Float, deviation: Float) {
        self.mean = mean
        self.deviation = abs(deviation)
        super.init(randomSource: source, lowestValue: Int((mean - 3 * abs(deviation)).rounded()), highestValue: Int((mean + 3 * abs(deviation)).rounded()))
    }

    open override func nextBool() -> Bool { Float(nextInt()) > mean }
    fileprivate override func draw(under count: Int) -> Int {
        let range = lowestValue...(lowestValue + max(1, count) - 1)
        for _ in 0..<100 {
            // Box and Muller's way to make two even numbers one that is near 0.
            let far = (-2 * log(Double(max(source.nextUniform(), 1e-7)))).squareRoot(), turn = cos(2 * .pi * Double(source.nextUniform()))
            let value = Int((Double(mean) + Double(deviation) * far * turn).rounded())
            if range.contains(value) { return value }
        }
        return min(max(Int(mean.rounded()), range.lowerBound), range.upperBound)
    }
}

/// Each number comes once before any comes again, as with a stack of cards.
open class GKShuffledDistribution: GKRandomDistribution {
    // Which card lies where, for the cards that were moved.
    private var moved: [Int: Int] = [:], left = 0

    open override func nextBool() -> Bool { Double(nextInt()) > (Double(lowestValue) + Double(highestValue)) / 2 }
    fileprivate override func draw(under count: Int) -> Int {
        for _ in 0..<1000 {
            if left <= 0 { (moved, left) = ([:], numberOfPossibleOutcomes) }
            let place = source.nextInt(upperBound: left), value = moved[place] ?? place
            left -= 1
            moved[place] = moved[left] ?? left
            moved[left] = nil
            if value < count { return lowestValue &+ value }
        }
        return super.draw(under: count)
    }
}
