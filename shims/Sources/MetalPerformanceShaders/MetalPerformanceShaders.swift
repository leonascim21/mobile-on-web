// A browser stand-in for Apple's MetalPerformanceShaders. A page has no Metal device, and everything here that
// computes is made with one, so only descriptors, sizes and settings ever exist. The rest is here to compile.
@_exported import Metal

public func MPSSupportsMTLDevice(_ device: (any MTLDevice)?) -> Bool { false }
public func MPSGetPreferredDevice(_ options: MPSDeviceOptions) -> (any MTLDevice)? { nil }

public typealias MPSCopyAllocator = (MPSKernel, any MTLCommandBuffer, any MTLTexture) -> any MTLTexture

public struct MPSDeviceOptions: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let lowPower = MPSDeviceOptions(rawValue: 1)
    public static let skipRemovable = MPSDeviceOptions(rawValue: 2)
}

public struct MPSKernelOptions: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let none: MPSKernelOptions = []
    public static let skipAPIValidation = MPSKernelOptions(rawValue: 1)
    public static let allowReducedPrecision = MPSKernelOptions(rawValue: 2)
    public static let disableInternalTiling = MPSKernelOptions(rawValue: 4)
    public static let insertDebugGroups = MPSKernelOptions(rawValue: 8)
    public static let verbose = MPSKernelOptions(rawValue: 16)
}

public enum MPSImageEdgeMode: UInt, Sendable { case zero = 0, clamp, mirror, mirrorWithEdge, constant }
public enum MPSAlphaType: UInt, Sendable { case nonPremultiplied = 0, alphaIsOne, premultiplied }

/// The low bits are the size of a value in bits, the high ones say what it is.
public enum MPSDataType: UInt32, Sendable {
    case invalid = 0
    case floatBit = 0x1000_0000, float32 = 0x1000_0020, float16 = 0x1000_0010
    case complexBit = 0x0100_0000, complexFloat32 = 0x1100_0040, complexFloat16 = 0x1100_0020
    case signedBit = 0x2000_0000, int2 = 0x2000_0002, int4 = 0x2000_0004, int8 = 0x2000_0008, int16 = 0x2000_0010
    case int32 = 0x2000_0020, int64 = 0x2000_0040
    case uInt2 = 2, uInt4 = 4, uInt8 = 8, uInt16 = 16, uInt32 = 32, uInt64 = 64
    case alternateEncodingBit = 0x8000_0000, bool = 0x8000_0008, bFloat16 = 0x9000_0010
    case normalizedBit = 0x4000_0000, unorm1 = 0x4000_0001, unorm8 = 0x4000_0008
    public static var intBit: MPSDataType { .signedBit }
    var bits: Int { Int(rawValue & 0xffff) }
}

// MARK: - Sizes

public struct MPSOffset: Hashable, Sendable {
    public var x = 0, y = 0, z = 0
    public init() {}
    public init(x: Int, y: Int, z: Int) { (self.x, self.y, self.z) = (x, y, z) }
}

public struct MPSOrigin: Hashable, Sendable {
    public var x = 0.0, y = 0.0, z = 0.0
    public init() {}
    public init(x: Double, y: Double, z: Double) { (self.x, self.y, self.z) = (x, y, z) }
}

public struct MPSSize: Hashable, Sendable {
    public var width = 0.0, height = 0.0, depth = 0.0
    public init() {}
    public init(width: Double, height: Double, depth: Double) { (self.width, self.height, self.depth) = (width, height, depth) }
}

public struct MPSRegion: Hashable, Sendable {
    public var origin = MPSOrigin(), size = MPSSize()
    public init() {}
    public init(origin: MPSOrigin, size: MPSSize) { (self.origin, self.size) = (origin, size) }
}

public struct MPSScaleTransform: Hashable, Sendable {
    public var scaleX = 0.0, scaleY = 0.0, translateX = 0.0, translateY = 0.0
    public init() {}
    public init(scaleX: Double, scaleY: Double, translateX: Double, translateY: Double) {
        (self.scaleX, self.scaleY, self.translateX, self.translateY) = (scaleX, scaleY, translateX, translateY)
    }
}

public struct MPSDimensionSlice: Hashable, Sendable {
    public var start = 0, length = 0
    public init() {}
    public init(start: Int, length: Int) { (self.start, self.length) = (start, length) }
}

/// As big as an edge can be told to Metal.
public let MPSRectNoClip = MTLRegion(origin: MTLOrigin(x: 0, y: 0, z: 0), size: MTLSize(width: Int.max, height: Int.max, depth: Int.max))

// MARK: - Kernels

open class MPSKernel: NSObject, _FieldCopying {
    public let device: any MTLDevice
    open var label: String?
    open var options: MPSKernelOptions = .none
    public init(device: any MTLDevice) {
        self.device = device
        super.init()
    }
    open func copy(with zone: NSZone? = nil, device: (any MTLDevice)?) -> Self { copy(with: zone) as! Self }
}

open class MPSCommandBuffer: NSObject {
    public let commandBuffer: any MTLCommandBuffer
    open var rootCommandBuffer: any MTLCommandBuffer { commandBuffer }
    public init(commandBuffer: any MTLCommandBuffer) {
        self.commandBuffer = commandBuffer
        super.init()
    }
    open func commitAndContinue() { commandBuffer.commit() }
    open func prefetchHeap(forWorkloadSize size: Int) {}
}

open class MPSState: NSObject {
    open var label: String?
    open var readCount = 1
    open var isTemporary: Bool { false }
    public let resource: (any MTLResource)?
    public init(resource: (any MTLResource)?) {
        self.resource = resource
        super.init()
    }
    open var resourceCount: Int { resource == nil ? 0 : 1 }
    open func synchronize(on commandBuffer: any MTLCommandBuffer) {}
}

// MARK: - Images

public enum MPSImageFeatureChannelFormat: UInt, Sendable {
    case none = 0, unorm8, unorm16, float16, float32
    /// The texture that holds that many channels.
    func pixelFormat(_ channels: Int) -> MTLPixelFormat {
        switch self {
        case .none: .invalid
        case .unorm8: channels == 1 ? .r8Unorm : channels == 2 ? .rg8Unorm : .rgba8Unorm
        case .unorm16: channels == 1 ? .r16Unorm : channels == 2 ? .rg16Unorm : .rgba16Unorm
        case .float16: channels == 1 ? .r16Float : channels == 2 ? .rg16Float : .rgba16Float
        case .float32: channels == 1 ? .r32Float : channels == 2 ? .rg32Float : .rgba32Float
        }
    }
}

public enum MPSDataLayout: UInt, Sendable {
    case HeightxWidthxFeatureChannels = 0, featureChannelsxHeightxWidth
}

public struct MPSImageReadWriteParams: Hashable, Sendable {
    public var featureChannelOffset = 0, numberOfFeatureChannelsToReadWrite = 0
    public init() {}
    public init(featureChannelOffset: Int, numberOfFeatureChannelsToReadWrite: Int) {
        self.featureChannelOffset = featureChannelOffset
        self.numberOfFeatureChannelsToReadWrite = numberOfFeatureChannelsToReadWrite
    }
}

open class MPSImageDescriptor: NSObject, _FieldCopying {
    open var width = 0
    open var height = 0
    open var featureChannels = 0
    open var numberOfImages = 1
    open var channelFormat: MPSImageFeatureChannelFormat = .none
    open var cpuCacheMode: MTLCPUCacheMode = .defaultCache
    open var storageMode: MTLStorageMode = .shared
    open var usage: MTLTextureUsage = [.shaderRead, .shaderWrite]
    open var pixelFormat: MTLPixelFormat { channelFormat.pixelFormat(featureChannels) }

    public override init() { super.init() }
    public convenience init(channelFormat: MPSImageFeatureChannelFormat, width: Int, height: Int, featureChannels: Int) {
        self.init(channelFormat: channelFormat, width: width, height: height, featureChannels: featureChannels, numberOfImages: 1,
                  usage: [.shaderRead, .shaderWrite])
    }
    public convenience init(
        channelFormat: MPSImageFeatureChannelFormat, width: Int, height: Int, featureChannels: Int, numberOfImages: Int, usage: MTLTextureUsage
    ) {
        self.init()
        self.channelFormat = channelFormat
        self.width = width
        self.height = height
        self.featureChannels = featureChannels
        self.numberOfImages = numberOfImages
        self.usage = usage
    }
}

open class MPSImage: NSObject {
    open var label: String?
    public let device: any MTLDevice
    public let texture: any MTLTexture
    public let featureChannels: Int
    open var width: Int { texture.width }
    open var height: Int { texture.height }
    open var numberOfImages: Int { 1 }
    open var pixelFormat: MTLPixelFormat { texture.pixelFormat }
    open var textureType: MTLTextureType { texture.textureType }
    open var usage: MTLTextureUsage { texture.usage }
    open var featureChannelFormat: MPSImageFeatureChannelFormat { .none }
    open var parent: MPSImage? { nil }

    public init(texture: any MTLTexture, featureChannels: Int) {
        device = texture.device
        self.texture = texture
        self.featureChannels = featureChannels
        super.init()
    }
    public convenience init(device: any MTLDevice, imageDescriptor: MPSImageDescriptor) {
        let texture = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: imageDescriptor.pixelFormat, width: imageDescriptor.width, height: imageDescriptor.height, mipmapped: false
        )
        texture.arrayLength = max(1, (imageDescriptor.featureChannels + 3) / 4 * imageDescriptor.numberOfImages)
        texture.textureType = texture.arrayLength > 1 ? .type2DArray : .type2D
        texture.usage = imageDescriptor.usage
        self.init(texture: device.makeTexture(descriptor: texture)!, featureChannels: imageDescriptor.featureChannels)
    }
    open func readBytes(_ dataBytes: UnsafeMutableRawPointer, dataLayout: MPSDataLayout, imageIndex: Int) {}
    open func readBytes(
        _ dataBytes: UnsafeMutableRawPointer, dataLayout: MPSDataLayout, bytesPerRow: Int, region: MTLRegion,
        featureChannelInfo: MPSImageReadWriteParams, imageIndex: Int
    ) {}
    open func writeBytes(_ dataBytes: UnsafeRawPointer, dataLayout: MPSDataLayout, imageIndex: Int) {}
    open func writeBytes(
        _ dataBytes: UnsafeRawPointer, dataLayout: MPSDataLayout, bytesPerRow: Int, region: MTLRegion,
        featureChannelInfo: MPSImageReadWriteParams, imageIndex: Int
    ) {}
    open func resourceSize() -> Int { texture.allocatedSize }
    open func synchronize(on commandBuffer: any MTLCommandBuffer) {}
}

open class MPSTemporaryImage: MPSImage {
    open var readCount = 1
    public convenience init(commandBuffer: any MTLCommandBuffer, imageDescriptor: MPSImageDescriptor) {
        self.init(device: commandBuffer.device, imageDescriptor: imageDescriptor)
    }
    public convenience init(commandBuffer: any MTLCommandBuffer, textureDescriptor: MTLTextureDescriptor) {
        self.init(texture: commandBuffer.device.makeTexture(descriptor: textureDescriptor)!, featureChannels: 4)
    }
    open class func prefetchStorage(with commandBuffer: any MTLCommandBuffer, imageDescriptorList descriptorList: [MPSImageDescriptor]) {}
}
