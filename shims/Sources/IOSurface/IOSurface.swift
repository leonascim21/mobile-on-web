// A browser stand-in for Apple's IOSurface. A surface is real memory, but only the app's own: nothing else can look it
// up, and the page doesn't show it when it is given to a layer.
@_exported import Foundation

public typealias IOSurfaceID = UInt32
/// Two names for one object here, so `as` works between them as it does on an iPhone.
public typealias IOSurfaceRef = IOSurface

open class IOSurface: NSObject, @unchecked Sendable {
    struct Plane { var width = 0, height = 0, bytesPerRow = 0, bytesPerElement = 1, elementWidth = 1, elementHeight = 1, offset = 0 }

    /// The memory, which every object for the same surface shares.
    final class Memory: @unchecked Sendable {
        let id: IOSurfaceID
        let whole: Plane
        let planes: [Plane]
        let size: Int
        let format: OSType
        let base: UnsafeMutableRawPointer
        let allowsCasting: Bool
        var values: [String: any Sendable] = [:]
        var seed: UInt32 = 0
        var uses: Int32 = 0
        var purgeability: UInt32 = 0

        private nonisolated(unsafe) static var last: IOSurfaceID = 0
        private struct Weak { weak var memory: Memory? }
        private nonisolated(unsafe) static var all: [IOSurfaceID: Weak] = [:]
        static func find(_ id: IOSurfaceID) -> Memory? { all[id]?.memory }

        init?(_ properties: [String: Any]) {
            func number(_ key: String, in values: [String: Any]) -> Int? {
                if let value = values[key] as? any BinaryInteger { return Int(truncatingIfNeeded: value) }
                return (values[key] as? NSNumber)?.intValue
            }
            func product(_ a: Int, _ b: Int) -> Int? {
                let (value, isTooBig) = a.multipliedReportingOverflow(by: b)
                return isTooBig ? nil : value
            }
            func plane(_ values: [String: Any], _ prefix: String) -> Plane? {
                var plane = Plane(width: number(prefix + "Width", in: values) ?? 0, height: number(prefix + "Height", in: values) ?? 0)
                plane.bytesPerElement = number(prefix + "BytesPerElement", in: values) ?? 1
                plane.elementWidth = max(1, number(prefix + "ElementWidth", in: values) ?? 1)
                plane.elementHeight = max(1, number(prefix + "ElementHeight", in: values) ?? 1)
                plane.offset = number(prefix + "Offset", in: values) ?? 0
                guard plane.width >= 0, plane.height >= 0, plane.bytesPerElement >= 0, plane.offset >= 0,
                      let row = product((plane.width + plane.elementWidth - 1) / plane.elementWidth, plane.bytesPerElement) else { return nil }
                plane.bytesPerRow = number(prefix + "BytesPerRow", in: values) ?? IOSurfaceAlignProperty(kIOSurfaceBytesPerRow, row)
                return plane.bytesPerRow >= row ? plane : nil
            }
            guard var whole = plane(properties, "IOSurface"), whole.width > 0, whole.height > 0 else { return nil }
            var end = whole.offset, planes: [Plane] = []
            for values in properties[kIOSurfacePlaneInfo] as? [[String: Any]] ?? [] {
                guard var one = plane(values, "IOSurfacePlane"), let size = product(one.bytesPerRow, (one.height + one.elementHeight - 1) / one.elementHeight) else { return nil }
                if values[kIOSurfacePlaneOffset] == nil { one.offset = end }
                end = max(end, one.offset + size)
                planes.append(one)
            }
            if planes.isEmpty {
                guard let size = product(whole.bytesPerRow, (whole.height + whole.elementHeight - 1) / whole.elementHeight) else { return nil }
                end += size
            } else if properties[kIOSurfaceBytesPerRow] == nil {
                whole.bytesPerRow = planes[0].bytesPerRow
            }
            let asked = number(kIOSurfaceAllocSize, in: properties) ?? end
            // A page has at most 4 GB, so a surface that takes a big part of it is refused like one a phone has no memory for.
            guard asked >= end, asked < 1 << 29 else { return nil }
            self.whole = whole
            self.planes = planes
            size = asked
            format = OSType(truncatingIfNeeded: number(kIOSurfacePixelFormat, in: properties) ?? 0)
            allowsCasting = properties[kIOSurfacePixelSizeCastingAllowed] as? Bool ?? true
            base = .allocate(byteCount: max(asked, 1), alignment: 64)
            base.initializeMemory(as: UInt8.self, repeating: 0, count: max(asked, 1))
            Self.last += 1
            id = Self.last
            Self.all[id] = Weak(memory: self)
        }
        deinit {
            Self.all[id] = nil
            base.deallocate()
        }

        func plane(_ index: Int) -> Plane {
            if planes.indices.contains(index) { return planes[index] }
            return planes.isEmpty && index == 0 ? whole : Plane()
        }
    }

    let memory: Memory

    init(memory: Memory) {
        self.memory = memory
        super.init()
    }
    public init?(properties: [IOSurfacePropertyKey: any Sendable]) {
        var plain: [String: Any] = [:]
        for (key, value) in properties {
            plain[key.rawValue] = (value as? [[IOSurfacePropertyKey: any Sendable]])?.map { Dictionary(uniqueKeysWithValues: $0.map { ($0.key.rawValue, $0.value) }) } ?? value
        }
        guard let memory = Memory(plain) else { return nil }
        self.memory = memory
        super.init()
    }
    public init(_ ref: IOSurfaceRef) {
        memory = ref.memory
        super.init()
    }
    public required init?(coder: NSCoder) { return nil }

    open override func isEqual(_ object: Any?) -> Bool { (object as? IOSurface)?.memory === memory }
    open override var hash: Int { Int(truncatingIfNeeded: memory.id) }

    @discardableResult
    open func lock(options: IOSurfaceLockOptions = [], seed: UnsafeMutablePointer<UInt32>?) -> kern_return_t {
        seed?.pointee = memory.seed
        return KERN_SUCCESS
    }
    @discardableResult
    open func unlock(options: IOSurfaceLockOptions = [], seed: UnsafeMutablePointer<UInt32>?) -> kern_return_t {
        if !options.contains(.readOnly) { memory.seed &+= 1 }
        seed?.pointee = memory.seed
        return KERN_SUCCESS
    }

    open var surfaceID: UInt32 { memory.id }
    open var seed: UInt32 { memory.seed }
    open var allocationSize: Int { memory.size }
    open var width: Int { memory.whole.width }
    open var height: Int { memory.whole.height }
    open var baseAddress: UnsafeMutableRawPointer { memory.base + memory.whole.offset }
    open var bytesPerRow: Int { memory.whole.bytesPerRow }
    open var bytesPerElement: Int { memory.whole.bytesPerElement }
    open var elementWidth: Int { memory.whole.elementWidth }
    open var elementHeight: Int { memory.whole.elementHeight }
    open var pixelFormat: OSType { memory.format }
    open var allowsPixelSizeCasting: Bool { memory.allowsCasting }

    open var planeCount: Int { memory.planes.count }
    open func widthOfPlane(at planeIndex: Int) -> Int { memory.plane(planeIndex).width }
    open func heightOfPlane(at planeIndex: Int) -> Int { memory.plane(planeIndex).height }
    open func bytesPerRowOfPlane(at planeIndex: Int) -> Int { memory.plane(planeIndex).bytesPerRow }
    open func bytesPerElementOfPlane(at planeIndex: Int) -> Int { memory.plane(planeIndex).bytesPerElement }
    open func elementWidthOfPlane(at planeIndex: Int) -> Int { memory.plane(planeIndex).elementWidth }
    open func elementHeightOfPlane(at planeIndex: Int) -> Int { memory.plane(planeIndex).elementHeight }
    open func baseAddressOfPlane(at planeIndex: Int) -> UnsafeMutableRawPointer { memory.base + memory.plane(planeIndex).offset }

    open func setAttachment(_ anObject: any Sendable, forKey key: String) { memory.values[key] = anObject }
    open func attachment(forKey key: String) -> (any Sendable)? { memory.values[key] }
    open func removeAttachment(forKey key: String) { memory.values[key] = nil }
    open func setAllAttachments(_ dict: [String: any Sendable]) { memory.values.merge(dict) { $1 } }
    open func allAttachments() -> [String: any Sendable]? { memory.values.isEmpty ? nil : memory.values }
    open func removeAllAttachments() { memory.values = [:] }

    open var isInUse: Bool { memory.uses > 0 }
    open var localUseCount: Int32 { memory.uses }
    open func incrementUseCount() { memory.uses += 1 }
    open func decrementUseCount() { memory.uses = max(0, memory.uses - 1) }

    @discardableResult
    open func setPurgeable(_ newState: IOSurfacePurgeabilityState, oldState: UnsafeMutablePointer<IOSurfacePurgeabilityState>?) -> kern_return_t {
        oldState?.pointee = IOSurfacePurgeabilityState(rawValue: memory.purgeability)
        guard newState != .purgeableKeepCurrent else { return KERN_SUCCESS }
        memory.purgeability = newState.rawValue
        if newState == .purgeableEmpty { memory.base.initializeMemory(as: UInt8.self, repeating: 0, count: memory.size) }
        return KERN_SUCCESS
    }
}

public struct IOSurfaceLockOptions: OptionSet, Sendable {
    public let rawValue: UInt32
    public init(rawValue: UInt32) { self.rawValue = rawValue }
    public static let readOnly = IOSurfaceLockOptions(rawValue: 1)
    public static let avoidSync = IOSurfaceLockOptions(rawValue: 2)
}

public struct IOSurfacePurgeabilityState: OptionSet, Sendable {
    public let rawValue: UInt32
    public init(rawValue: UInt32) { self.rawValue = rawValue }
    public static let purgeableVolatile = IOSurfacePurgeabilityState(rawValue: 1)
    public static let purgeableEmpty = IOSurfacePurgeabilityState(rawValue: 2)
    public static let purgeableKeepCurrent = IOSurfacePurgeabilityState(rawValue: 3)
}

public struct IOSurfacePropertyKey: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let width = Self(rawValue: kIOSurfaceWidth)
    public static let height = Self(rawValue: kIOSurfaceHeight)
    public static let bytesPerRow = Self(rawValue: kIOSurfaceBytesPerRow)
    public static let bytesPerElement = Self(rawValue: kIOSurfaceBytesPerElement)
    public static let elementWidth = Self(rawValue: kIOSurfaceElementWidth)
    public static let elementHeight = Self(rawValue: kIOSurfaceElementHeight)
    public static let offset = Self(rawValue: kIOSurfaceOffset)
    public static let allocSize = Self(rawValue: kIOSurfaceAllocSize)
    public static let pixelFormat = Self(rawValue: kIOSurfacePixelFormat)
    public static let cacheMode = Self(rawValue: kIOSurfaceCacheMode)
    public static let pixelSizeCastingAllowed = Self(rawValue: kIOSurfacePixelSizeCastingAllowed)
    public static let name = Self(rawValue: kIOSurfaceName)
    public static let planeInfo = Self(rawValue: kIOSurfacePlaneInfo)
    public static let planeWidth = Self(rawValue: kIOSurfacePlaneWidth)
    public static let planeHeight = Self(rawValue: kIOSurfacePlaneHeight)
    public static let planeBytesPerRow = Self(rawValue: kIOSurfacePlaneBytesPerRow)
    public static let planeBytesPerElement = Self(rawValue: kIOSurfacePlaneBytesPerElement)
    public static let planeElementWidth = Self(rawValue: kIOSurfacePlaneElementWidth)
    public static let planeElementHeight = Self(rawValue: kIOSurfacePlaneElementHeight)
    public static let planeOffset = Self(rawValue: kIOSurfacePlaneOffset)
    public static let planeBase = Self(rawValue: kIOSurfacePlaneBase)
    public static let planeSize = Self(rawValue: kIOSurfacePlaneSize)
}
