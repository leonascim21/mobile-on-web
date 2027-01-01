import Metal

// The image filters.

open class MPSUnaryImageKernel: MPSKernel {
    open var offset = MPSOffset()
    open var clipRect = MPSRectNoClip
    open var edgeMode: MPSImageEdgeMode = .zero
    open func encode(commandBuffer: any MTLCommandBuffer, sourceTexture: any MTLTexture, destinationTexture: any MTLTexture) {}
    open func encode(commandBuffer: any MTLCommandBuffer, sourceImage: MPSImage, destinationImage: MPSImage) {}
    @discardableResult
    open func encode(
        commandBuffer: any MTLCommandBuffer, inPlaceTexture texture: UnsafeMutablePointer<any MTLTexture>, fallbackCopyAllocator copyAllocator: MPSCopyAllocator? = nil
    ) -> Bool { false }
    open func sourceRegion(destinationSize: MTLSize) -> MPSRegion {
        MPSRegion(
            origin: MPSOrigin(x: Double(offset.x), y: Double(offset.y), z: Double(offset.z)),
            size: MPSSize(width: Double(destinationSize.width), height: Double(destinationSize.height), depth: Double(destinationSize.depth))
        )
    }
}

open class MPSBinaryImageKernel: MPSKernel {
    open var primaryOffset = MPSOffset()
    open var secondaryOffset = MPSOffset()
    open var primaryEdgeMode: MPSImageEdgeMode = .zero
    open var secondaryEdgeMode: MPSImageEdgeMode = .zero
    open var clipRect = MPSRectNoClip
    open func encode(
        commandBuffer: any MTLCommandBuffer, primaryTexture: any MTLTexture, secondaryTexture: any MTLTexture, destinationTexture: any MTLTexture
    ) {}
    open func encode(commandBuffer: any MTLCommandBuffer, primaryImage: MPSImage, secondaryImage: MPSImage, destinationImage: MPSImage) {}
}

open class MPSImageGaussianBlur: MPSUnaryImageKernel {
    public let sigma: Float
    public init(device: any MTLDevice, sigma: Float) {
        self.sigma = sigma
        super.init(device: device)
    }
}

/// A filter that looks at a rectangle around each pixel.
open class _MetalPerformanceShadersWindow: MPSUnaryImageKernel {
    public let kernelWidth: Int
    public let kernelHeight: Int
    init(_ device: any MTLDevice, _ width: Int, _ height: Int) {
        kernelWidth = width
        kernelHeight = height
        super.init(device: device)
    }
}

open class MPSImageBox: _MetalPerformanceShadersWindow {
    public init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int) { super.init(device, kernelWidth, kernelHeight) }
}
open class MPSImageTent: MPSImageBox {}

open class MPSImageAreaMax: _MetalPerformanceShadersWindow {
    public init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int) { super.init(device, kernelWidth, kernelHeight) }
}
open class MPSImageAreaMin: MPSImageAreaMax {}

open class MPSImageDilate: _MetalPerformanceShadersWindow {
    public init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int, values: UnsafePointer<Float>) { super.init(device, kernelWidth, kernelHeight) }
}
open class MPSImageErode: MPSImageDilate {}

open class MPSImageConvolution: _MetalPerformanceShadersWindow {
    open var bias: Float = 0
    public init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int, weights kernelWeights: UnsafePointer<Float>) {
        super.init(device, kernelWidth, kernelHeight)
    }
}

open class MPSImageMedian: MPSUnaryImageKernel {
    public let kernelDiameter: Int
    public init(device: any MTLDevice, kernelDiameter: Int) {
        self.kernelDiameter = kernelDiameter
        super.init(device: device)
    }
    open class func maxKernelDiameter() -> Int { 9 }
    open class func minKernelDiameter() -> Int { 3 }
}

open class MPSImageLaplacian: MPSUnaryImageKernel { open var bias: Float = 0 }

open class MPSImageSobel: MPSUnaryImageKernel {
    public override init(device: any MTLDevice) { super.init(device: device) }
    public init(device: any MTLDevice, linearGrayColorTransform transform: UnsafePointer<Float>) { super.init(device: device) }
}

open class MPSImageThresholdBinary: MPSUnaryImageKernel {
    public let thresholdValue: Float
    public let maximumValue: Float
    public init(device: any MTLDevice, thresholdValue: Float, maximumValue: Float, linearGrayColorTransform transform: UnsafePointer<Float>?) {
        self.thresholdValue = thresholdValue
        self.maximumValue = maximumValue
        super.init(device: device)
    }
}
open class MPSImageThresholdBinaryInverse: MPSImageThresholdBinary {}

/// A filter that cuts everything off below, above or to a value.
open class _MetalPerformanceShadersThreshold: MPSUnaryImageKernel {
    public let thresholdValue: Float
    public init(device: any MTLDevice, thresholdValue: Float, linearGrayColorTransform transform: UnsafePointer<Float>?) {
        self.thresholdValue = thresholdValue
        super.init(device: device)
    }
}
open class MPSImageThresholdTruncate: _MetalPerformanceShadersThreshold {}
open class MPSImageThresholdToZero: _MetalPerformanceShadersThreshold {}
open class MPSImageThresholdToZeroInverse: _MetalPerformanceShadersThreshold {}

open class MPSImageScale: MPSUnaryImageKernel { open var scaleTransform: UnsafePointer<MPSScaleTransform>? }
open class MPSImageBilinearScale: MPSImageScale {}
open class MPSImageLanczosScale: MPSImageScale {}

open class MPSImageTranspose: MPSUnaryImageKernel {}
open class MPSImageIntegral: MPSUnaryImageKernel {}
open class MPSImageIntegralOfSquares: MPSUnaryImageKernel {}
open class MPSImageStatisticsMean: MPSUnaryImageKernel { open var clipRectSource = MPSRectNoClip }
open class MPSImageStatisticsMeanAndVariance: MPSUnaryImageKernel { open var clipRectSource = MPSRectNoClip }
open class MPSImageStatisticsMinAndMax: MPSUnaryImageKernel { open var clipRectSource = MPSRectNoClip }

open class MPSImagePyramid: MPSUnaryImageKernel {
    public override init(device: any MTLDevice) { super.init(device: device) }
    public init(device: any MTLDevice, centerWeight: Float) { super.init(device: device) }
    public init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int, weights kernelWeights: UnsafePointer<Float>) { super.init(device: device) }
}
open class MPSImageGaussianPyramid: MPSImagePyramid {}
open class MPSImageLaplacianPyramid: MPSImagePyramid {
    open var laplacianBias: Float = 0
    open var laplacianScale: Float = 1
}

open class MPSImageArithmetic: MPSBinaryImageKernel {
    open var primaryScale: Float = 1
    open var secondaryScale: Float = 1
    open var bias: Float = 0
    open var minimumValue: Float = -.greatestFiniteMagnitude
    open var maximumValue: Float = .greatestFiniteMagnitude
    open var primaryStrideInPixels = MTLSize(width: 1, height: 1, depth: 1)
    open var secondaryStrideInPixels = MTLSize(width: 1, height: 1, depth: 1)
}
open class MPSImageAdd: MPSImageArithmetic {}
open class MPSImageSubtract: MPSImageArithmetic {}
open class MPSImageMultiply: MPSImageArithmetic {}
open class MPSImageDivide: MPSImageArithmetic {}

// MARK: - Histograms

public struct MPSImageHistogramInfo {
    public var numberOfHistogramEntries = 0
    public var histogramForAlpha: ObjCBool = false
    public var minPixelValue = SIMD4<Float>()
    public var maxPixelValue = SIMD4<Float>()
    public init() {}
    public init(numberOfHistogramEntries: Int, histogramForAlpha: ObjCBool, minPixelValue: SIMD4<Float>, maxPixelValue: SIMD4<Float>) {
        self.numberOfHistogramEntries = numberOfHistogramEntries
        self.histogramForAlpha = histogramForAlpha
        self.minPixelValue = minPixelValue
        self.maxPixelValue = maxPixelValue
    }
}

open class MPSImageHistogram: MPSKernel {
    public let histogramInfo: MPSImageHistogramInfo
    open var clipRectSource = MPSRectNoClip
    open var zeroHistogram = true
    open var minPixelThresholdValue = SIMD4<Float>()
    public init(device: any MTLDevice, histogramInfo: UnsafePointer<MPSImageHistogramInfo>) {
        self.histogramInfo = histogramInfo.pointee
        super.init(device: device)
    }
    open func encode(to commandBuffer: any MTLCommandBuffer, sourceTexture source: any MTLTexture, histogram: any MTLBuffer, histogramOffset: Int) {}
    /// A count takes four bytes, for each entry of each channel.
    open func histogramSize(forSourceFormat sourceFormat: MTLPixelFormat) -> Int {
        histogramInfo.numberOfHistogramEntries * 4 * (histogramInfo.histogramForAlpha.boolValue ? 4 : 3)
    }
}

open class MPSImageHistogramEqualization: MPSUnaryImageKernel {
    public let histogramInfo: MPSImageHistogramInfo
    public init(device: any MTLDevice, histogramInfo: UnsafePointer<MPSImageHistogramInfo>) {
        self.histogramInfo = histogramInfo.pointee
        super.init(device: device)
    }
    open func encodeTransform(to commandBuffer: any MTLCommandBuffer, sourceTexture source: any MTLTexture, histogram: any MTLBuffer, histogramOffset: Int) {}
}

open class MPSImageHistogramSpecification: MPSUnaryImageKernel {
    public let histogramInfo: MPSImageHistogramInfo
    public init(device: any MTLDevice, histogramInfo: UnsafePointer<MPSImageHistogramInfo>) {
        self.histogramInfo = histogramInfo.pointee
        super.init(device: device)
    }
    open func encodeTransform(
        to commandBuffer: any MTLCommandBuffer, sourceTexture source: any MTLTexture, sourceHistogram: any MTLBuffer, sourceHistogramOffset: Int,
        desiredHistogram: any MTLBuffer, desiredHistogramOffset: Int
    ) {}
}
