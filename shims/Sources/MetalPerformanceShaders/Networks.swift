import Metal

// The layers of a neural network, as far as an app runs one with them. Training is left out.

open class MPSCNNKernel: MPSKernel {
    open var offset = MPSOffset()
    open var clipRect = MPSRectNoClip
    open var destinationFeatureChannelOffset = 0
    open var sourceFeatureChannelOffset = 0
    open var sourceFeatureChannelMaxCount = Int.max
    open var edgeMode: MPSImageEdgeMode = .zero
    open var kernelWidth: Int { 1 }
    open var kernelHeight: Int { 1 }
    open var strideInPixelsX: Int { 1 }
    open var strideInPixelsY: Int { 1 }
    open var dilationRateX: Int { 1 }
    open var dilationRateY: Int { 1 }
    open var isBackwards: Bool { false }
    open func encode(commandBuffer: any MTLCommandBuffer, sourceImage: MPSImage, destinationImage: MPSImage) {}
    open func encode(commandBuffer: any MTLCommandBuffer, sourceImage: MPSImage) -> MPSImage {
        MPSImage(texture: sourceImage.texture, featureChannels: sourceImage.featureChannels)
    }
    open func encodeBatch(commandBuffer: any MTLCommandBuffer, sourceImages: [MPSImage], destinationImages: [MPSImage]) {}
    open func encodeBatch(commandBuffer: any MTLCommandBuffer, sourceImages: [MPSImage]) -> [MPSImage] {
        sourceImages.map { encode(commandBuffer: commandBuffer, sourceImage: $0) }
    }
}

// MARK: - Neurons

public enum MPSCNNNeuronType: Int32, Sendable {
    case none = 0, reLU, linear, sigmoid, hardSigmoid, tanH, absolute, softPlus, softSign, ELU, pReLU, reLUN, power, exponential, logarithm, geLU, count
}

open class MPSNNNeuronDescriptor: NSObject, _FieldCopying {
    open var neuronType: MPSCNNNeuronType = .none
    open var a: Float = 0
    open var b: Float = 0
    open var c: Float = 0
    open var data: Data?
    open class func cnnNeuronDescriptor(with neuronType: MPSCNNNeuronType) -> MPSNNNeuronDescriptor { cnnNeuronDescriptor(with: neuronType, a: 0) }
    open class func cnnNeuronDescriptor(with neuronType: MPSCNNNeuronType, a: Float) -> MPSNNNeuronDescriptor { cnnNeuronDescriptor(with: neuronType, a: a, b: 0) }
    open class func cnnNeuronDescriptor(with neuronType: MPSCNNNeuronType, a: Float, b: Float) -> MPSNNNeuronDescriptor {
        cnnNeuronDescriptor(with: neuronType, a: a, b: b, c: 0)
    }
    open class func cnnNeuronDescriptor(with neuronType: MPSCNNNeuronType, a: Float, b: Float, c: Float) -> MPSNNNeuronDescriptor {
        let descriptor = MPSNNNeuronDescriptor()
        descriptor.neuronType = neuronType
        (descriptor.a, descriptor.b, descriptor.c) = (a, b, c)
        return descriptor
    }
    open class func cnnNeuronPReLUDescriptor(with data: Data, noCopy: Bool) -> MPSNNNeuronDescriptor {
        let descriptor = cnnNeuronDescriptor(with: .pReLU)
        descriptor.data = data
        return descriptor
    }
}

open class MPSCNNNeuron: MPSCNNKernel {
    private let neuron: MPSNNNeuronDescriptor
    open var neuronType: MPSCNNNeuronType { neuron.neuronType }
    open var a: Float { neuron.a }
    open var b: Float { neuron.b }
    open var c: Float { neuron.c }
    open var data: Data? { neuron.data }
    public init(device: any MTLDevice, neuronDescriptor: MPSNNNeuronDescriptor) {
        neuron = neuronDescriptor
        super.init(device: device)
    }
}

open class MPSCNNNeuronReLU: MPSCNNNeuron {
    public init(device: any MTLDevice, a: Float) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .reLU, a: a)) }
}
open class MPSCNNNeuronReLUN: MPSCNNNeuron {
    public init(device: any MTLDevice, a: Float, b: Float) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .reLUN, a: a, b: b)) }
}
open class MPSCNNNeuronLinear: MPSCNNNeuron {
    public init(device: any MTLDevice, a: Float, b: Float) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .linear, a: a, b: b)) }
}
open class MPSCNNNeuronHardSigmoid: MPSCNNNeuron {
    public init(device: any MTLDevice, a: Float, b: Float) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .hardSigmoid, a: a, b: b)) }
}
open class MPSCNNNeuronTanH: MPSCNNNeuron {
    public init(device: any MTLDevice, a: Float, b: Float) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .tanH, a: a, b: b)) }
}
open class MPSCNNNeuronELU: MPSCNNNeuron {
    public init(device: any MTLDevice, a: Float) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .ELU, a: a)) }
}
open class MPSCNNNeuronSigmoid: MPSCNNNeuron {
    public init(device: any MTLDevice) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .sigmoid)) }
}
open class MPSCNNNeuronAbsolute: MPSCNNNeuron {
    public init(device: any MTLDevice) { super.init(device: device, neuronDescriptor: .cnnNeuronDescriptor(with: .absolute)) }
}
open class MPSCNNNeuronPReLU: MPSCNNNeuron {
    public init(device: any MTLDevice, a: UnsafePointer<Float>, count: Int) {
        super.init(device: device, neuronDescriptor: .cnnNeuronPReLUDescriptor(with: Data(bytes: a, count: count * 4), noCopy: false))
    }
}

// MARK: - Convolutions

open class MPSCNNConvolutionDescriptor: NSObject, _FieldCopying {
    open var kernelWidth = 1
    open var kernelHeight = 1
    open var inputFeatureChannels = 1
    open var outputFeatureChannels = 1
    open var strideInPixelsX = 1
    open var strideInPixelsY = 1
    open var dilationRateX = 1
    open var dilationRateY = 1
    open var groups = 1
    open var neuron: MPSCNNNeuron?
    open var fusedNeuronDescriptor = MPSNNNeuronDescriptor()

    public convenience init(kernelWidth: Int, kernelHeight: Int, inputFeatureChannels: Int, outputFeatureChannels: Int) {
        self.init()
        self.kernelWidth = kernelWidth
        self.kernelHeight = kernelHeight
        self.inputFeatureChannels = inputFeatureChannels
        self.outputFeatureChannels = outputFeatureChannels
    }
    public convenience init(
        kernelWidth: Int, kernelHeight: Int, inputFeatureChannels: Int, outputFeatureChannels: Int, neuronFilter: MPSCNNNeuron?
    ) {
        self.init(kernelWidth: kernelWidth, kernelHeight: kernelHeight, inputFeatureChannels: inputFeatureChannels, outputFeatureChannels: outputFeatureChannels)
        neuron = neuronFilter
    }
    open func setNeuronType(_ neuronType: MPSCNNNeuronType, parameterA: Float, parameterB: Float) {
        fusedNeuronDescriptor = .cnnNeuronDescriptor(with: neuronType, a: parameterA, b: parameterB)
    }
    open func neuronType() -> MPSCNNNeuronType { fusedNeuronDescriptor.neuronType }
    open func neuronParameterA() -> Float { fusedNeuronDescriptor.a }
    open func neuronParameterB() -> Float { fusedNeuronDescriptor.b }
}
open class MPSCNNDepthWiseConvolutionDescriptor: MPSCNNConvolutionDescriptor {
    open var channelMultiplier: Int { max(1, outputFeatureChannels / max(1, inputFeatureChannels)) }
}

public enum MPSCNNConvolutionFlags: UInt, Sendable { case none = 0 }
public enum MPSCNNWeightsQuantizationType: UInt32, Sendable { case none = 0, linear, lookupTable }

public protocol MPSCNNConvolutionDataSource: NSObjectProtocol {
    func dataType() -> MPSDataType
    func descriptor() -> MPSCNNConvolutionDescriptor
    func weights() -> UnsafeMutableRawPointer
    func biasTerms() -> UnsafeMutablePointer<Float>?
    func load() -> Bool
    func purge()
    func label() -> String?
    func weightsQuantizationType() -> MPSCNNWeightsQuantizationType
}
extension MPSCNNConvolutionDataSource {
    public func weightsQuantizationType() -> MPSCNNWeightsQuantizationType { .none }
}

open class MPSCNNConvolution: MPSCNNKernel {
    private let descriptor: MPSCNNConvolutionDescriptor
    open var inputFeatureChannels: Int { descriptor.inputFeatureChannels }
    open var outputFeatureChannels: Int { descriptor.outputFeatureChannels }
    open var groups: Int { descriptor.groups }
    open var neuron: MPSCNNNeuron? { descriptor.neuron }
    open override var kernelWidth: Int { descriptor.kernelWidth }
    open override var kernelHeight: Int { descriptor.kernelHeight }
    open override var strideInPixelsX: Int { descriptor.strideInPixelsX }
    open override var strideInPixelsY: Int { descriptor.strideInPixelsY }
    open override var dilationRateX: Int { descriptor.dilationRateX }
    open override var dilationRateY: Int { descriptor.dilationRateY }

    public init(device: any MTLDevice, weights: any MPSCNNConvolutionDataSource) {
        descriptor = weights.descriptor()
        super.init(device: device)
    }
    public init(
        device: any MTLDevice, convolutionDescriptor: MPSCNNConvolutionDescriptor, kernelWeights: UnsafePointer<Float>,
        biasTerms: UnsafePointer<Float>?, flags: MPSCNNConvolutionFlags
    ) {
        descriptor = convolutionDescriptor
        super.init(device: device)
    }
    open func reloadWeightsAndBiasesFromDataSource() {}
}
open class MPSCNNFullyConnected: MPSCNNConvolution {}
open class MPSCNNConvolutionTranspose: MPSCNNConvolution {}

// MARK: - Pooling and the rest

open class MPSCNNPooling: MPSCNNKernel {
    private let size: (width: Int, height: Int, strideX: Int, strideY: Int)
    open override var kernelWidth: Int { size.width }
    open override var kernelHeight: Int { size.height }
    open override var strideInPixelsX: Int { size.strideX }
    open override var strideInPixelsY: Int { size.strideY }
    public init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int, strideInPixelsX: Int, strideInPixelsY: Int) {
        size = (kernelWidth, kernelHeight, strideInPixelsX, strideInPixelsY)
        super.init(device: device)
    }
    public convenience init(device: any MTLDevice, kernelWidth: Int, kernelHeight: Int) {
        self.init(device: device, kernelWidth: kernelWidth, kernelHeight: kernelHeight, strideInPixelsX: 1, strideInPixelsY: 1)
    }
}
open class MPSCNNPoolingMax: MPSCNNPooling {}
open class MPSCNNPoolingAverage: MPSCNNPooling {
    open var zeroPadSizeX = 0
    open var zeroPadSizeY = 0
}
open class MPSCNNPoolingL2Norm: MPSCNNPooling {}

open class MPSCNNSoftMax: MPSCNNKernel {}
open class MPSCNNLogSoftMax: MPSCNNKernel {}

open class MPSCNNUpsampling: MPSCNNKernel {
    public let scaleFactorX: Double
    public let scaleFactorY: Double
    init(_ device: any MTLDevice, _ x: Int, _ y: Int) {
        scaleFactorX = Double(x)
        scaleFactorY = Double(y)
        super.init(device: device)
    }
}
open class MPSCNNUpsamplingNearest: MPSCNNUpsampling {
    public init(device: any MTLDevice, integerScaleFactorX: Int, integerScaleFactorY: Int) { super.init(device, integerScaleFactorX, integerScaleFactorY) }
}
open class MPSCNNUpsamplingBilinear: MPSCNNUpsampling {
    public init(device: any MTLDevice, integerScaleFactorX: Int, integerScaleFactorY: Int) { super.init(device, integerScaleFactorX, integerScaleFactorY) }
}
