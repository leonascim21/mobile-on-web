import Foundation
import CoreMedia
import CoreVideo

// Effects between frames, which need a neural engine. None is supported, so no configuration or parameters are ever made.

public protocol VTFrameProcessorConfiguration: NSObjectProtocol, Sendable {
    static var isSupported: Bool { get }
    var sourcePixelBufferAttributes: [String: any Sendable] { get }
    var destinationPixelBufferAttributes: [String: any Sendable] { get }
    var nextFrameCount: Int? { get }
    var previousFrameCount: Int? { get }
    static var maximumDimensions: CMVideoDimensions? { get }
    static var minimumDimensions: CMVideoDimensions? { get }
}

extension VTFrameProcessorConfiguration {
    public var nextFrameCount: Int? { nil }
    public var previousFrameCount: Int? { nil }
    public static var maximumDimensions: CMVideoDimensions? { nil }
    public static var minimumDimensions: CMVideoDimensions? { nil }
}

public protocol VTFrameProcessorParameters: NSObjectProtocol {
    var sourceFrame: VTFrameProcessorFrame { get }
    var destinationFrame: VTFrameProcessorFrame? { get }
    var destinationFrames: [VTFrameProcessorFrame]? { get }
}

extension VTFrameProcessorParameters {
    public var destinationFrame: VTFrameProcessorFrame? { nil }
    public var destinationFrames: [VTFrameProcessorFrame]? { nil }
}

open class VTFrameProcessor: NSObject {
    public override init() { super.init() }
    open func startSession(configuration: any VTFrameProcessorConfiguration) throws { throw VTFrameProcessorError(.initializationFailed) }
    open func endSession() {}
    @preconcurrency open func process(
        parameters: any VTFrameProcessorParameters, completionHandler: @escaping @Sendable (any VTFrameProcessorParameters, (any Error)?) -> Void
    ) {
        nonisolated(unsafe) let parameters = parameters
        DispatchQueue.main.async { completionHandler(parameters, VTFrameProcessorError(.sessionNotStarted)) }
    }
    open func process(parameters: any VTFrameProcessorParameters) async throws -> any VTFrameProcessorParameters {
        throw VTFrameProcessorError(.sessionNotStarted)
    }
}

open class VTFrameProcessorFrame: NSObject {
    public let buffer: CVPixelBuffer
    public let presentationTimeStamp: CMTime
    public init?(buffer: CVPixelBuffer, presentationTimeStamp: CMTime) {
        self.buffer = buffer
        self.presentationTimeStamp = presentationTimeStamp
        super.init()
    }
}

open class VTFrameProcessorOpticalFlow: NSObject {
    public let forwardFlow: CVPixelBuffer
    public let backwardFlow: CVPixelBuffer
    public init?(forwardFlow: CVPixelBuffer, backwardFlow: CVPixelBuffer) {
        self.forwardFlow = forwardFlow
        self.backwardFlow = backwardFlow
        super.init()
    }
}

/// What the configurations have in common.
open class _VideoToolboxConfiguration: NSObject, VTFrameProcessorConfiguration, @unchecked Sendable {
    public enum QualityPrioritization: Int, Sendable { case normal = 1, quality }
    public enum Revision: Int, Sendable { case revision1 = 1 }
    open class var isSupported: Bool { false }
    open class var supportedRevisions: IndexSet { IndexSet() }
    open class var defaultRevision: Revision { .revision1 }
    open var sourcePixelBufferAttributes: [String: any Sendable] { [:] }
    open var destinationPixelBufferAttributes: [String: any Sendable] { [:] }
    open var supportedPixelFormats: [OSType] { [] }
    open var frameWidth: Int { 0 }
    open var frameHeight: Int { 0 }
    open var usePrecomputedFlow: Bool { false }
    open var qualityPrioritization: QualityPrioritization { .normal }
    open var revision: Revision { .revision1 }
    override init() { super.init() }
}

open class VTFrameRateConversionConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    public init?(frameWidth: Int, frameHeight: Int, usePrecomputedFlow: Bool, qualityPrioritization: QualityPrioritization, revision: Revision) { return nil }
}

open class VTMotionBlurConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    public init?(frameWidth: Int, frameHeight: Int, usePrecomputedFlow: Bool, qualityPrioritization: QualityPrioritization, revision: Revision) { return nil }
}

open class VTOpticalFlowConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    public init?(frameWidth: Int, frameHeight: Int, qualityPrioritization: QualityPrioritization, revision: Revision) { return nil }
}

open class VTTemporalNoiseFilterConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    open class var supportedSourcePixelFormats: [OSType] { [] }
    public init?(frameWidth: Int, frameHeight: Int, sourcePixelFormat: OSType) { return nil }
}

open class VTLowLatencyFrameInterpolationConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    open var numberOfInterpolatedFrames: Int { 0 }
    open var spatialScaleFactor: Int { 1 }
    public init?(frameWidth: Int, frameHeight: Int, numberOfInterpolatedFrames: Int) { return nil }
    public init?(frameWidth: Int, frameHeight: Int, spatialScaleFactor: Int) { return nil }
}

open class VTLowLatencySuperResolutionScalerConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    private let width: Int, height: Int
    public let scaleFactor: Float
    open override var frameWidth: Int { width }
    open override var frameHeight: Int { height }
    open class func supportedScaleFactors(frameWidth: Int, frameHeight: Int) -> [Float] { [] }
    public init(frameWidth: Int, frameHeight: Int, scaleFactor: Float) {
        width = frameWidth
        height = frameHeight
        self.scaleFactor = scaleFactor
        super.init()
    }
}

open class VTSuperResolutionScalerConfiguration: _VideoToolboxConfiguration, @unchecked Sendable {
    public enum InputType: Int, Sendable { case video = 1, image }
    public enum ModelStatus: Int, Sendable { case downloadRequired = 0, downloading, ready }
    open class var supportedScaleFactors: [Int] { [] }
    open var scaleFactor: Int { 1 }
    open var inputType: InputType { .video }
    open var usesPrecomputedFlow: Bool { false }
    open var configurationModelStatus: ModelStatus { .downloadRequired }
    open var configurationModelPercentageAvailable: Float { 0 }
    public init?(
        frameWidth: Int, frameHeight: Int, scaleFactor: Int, inputType: InputType, usePrecomputedFlow: Bool,
        qualityPrioritization: QualityPrioritization, revision: Revision
    ) { return nil }
    @preconcurrency open func downloadConfigurationModel(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(VTFrameProcessorError(.assetDownloadFailed)) }
    }
    open func downloadConfigurationModel() async throws { throw VTFrameProcessorError(.assetDownloadFailed) }
}

/// What the parameters have in common.
open class _VideoToolboxParameters: NSObject, VTFrameProcessorParameters {
    public enum SubmissionMode: Int, Sendable { case random = 1, sequential, sequentialReferencesUnchanged }
    public let sourceFrame: VTFrameProcessorFrame
    public let destinationFrame: VTFrameProcessorFrame?
    public let destinationFrames: [VTFrameProcessorFrame]?
    init(_ sourceFrame: VTFrameProcessorFrame, to destinationFrame: VTFrameProcessorFrame? = nil, _ destinationFrames: [VTFrameProcessorFrame]? = nil) {
        self.sourceFrame = sourceFrame
        self.destinationFrame = destinationFrame
        self.destinationFrames = destinationFrames
        super.init()
    }
}

open class VTFrameRateConversionParameters: _VideoToolboxParameters {
    public init?(
        sourceFrame: VTFrameProcessorFrame, nextFrame: VTFrameProcessorFrame, opticalFlow: VTFrameProcessorOpticalFlow?,
        interpolationPhase: [Float], submissionMode: SubmissionMode, destinationFrames: [VTFrameProcessorFrame]
    ) { return nil }
}

open class VTLowLatencyFrameInterpolationParameters: _VideoToolboxParameters {
    public init?(
        sourceFrame: VTFrameProcessorFrame, previousFrame: VTFrameProcessorFrame, interpolationPhase: [Float],
        destinationFrames: [VTFrameProcessorFrame]
    ) { return nil }
}

open class VTLowLatencySuperResolutionScalerParameters: _VideoToolboxParameters {
    public init(sourceFrame: VTFrameProcessorFrame, destinationFrame: VTFrameProcessorFrame) { super.init(sourceFrame, to: destinationFrame) }
}

open class VTMotionBlurParameters: _VideoToolboxParameters {
    public init?(
        sourceFrame: VTFrameProcessorFrame, nextFrame: VTFrameProcessorFrame?, previousFrame: VTFrameProcessorFrame?,
        nextOpticalFlow: VTFrameProcessorOpticalFlow?, previousOpticalFlow: VTFrameProcessorOpticalFlow?, motionBlurStrength: Int,
        submissionMode: SubmissionMode, destinationFrame: VTFrameProcessorFrame
    ) { return nil }
}

open class VTOpticalFlowParameters: _VideoToolboxParameters {
    public init?(
        sourceFrame: VTFrameProcessorFrame, nextFrame: VTFrameProcessorFrame, submissionMode: SubmissionMode,
        destinationOpticalFlow: VTFrameProcessorOpticalFlow
    ) { return nil }
}

open class VTSuperResolutionScalerParameters: _VideoToolboxParameters {
    public init?(
        sourceFrame: VTFrameProcessorFrame, previousFrame: VTFrameProcessorFrame?, previousOutputFrame: VTFrameProcessorFrame?,
        opticalFlow: VTFrameProcessorOpticalFlow?, submissionMode: SubmissionMode, destinationFrame: VTFrameProcessorFrame
    ) { return nil }
}

open class VTTemporalNoiseFilterParameters: _VideoToolboxParameters {
    open var filterStrength: Float = 0
    open var hasDiscontinuity = false
    public init?(
        sourceFrame: VTFrameProcessorFrame, nextFrames: [VTFrameProcessorFrame], previousFrames: [VTFrameProcessorFrame],
        destinationFrame: VTFrameProcessorFrame, filterStrength: Float, hasDiscontinuity: Bool
    ) { return nil }
}

// MARK: - Errors

public let VTFrameProcessorErrorDomain = VTFrameProcessorError.errorDomain

public struct VTFrameProcessorError: CustomNSError, Hashable, Sendable {
    public enum Code: Int, Sendable {
        case unknownError = -19730, unsupportedResolution = -19731, sessionNotStarted = -19732, sessionAlreadyActive = -19733
        case fatalError = -19734, sessionLevelError = -19735, initializationFailed = -19736, unsupportedInput = -19737
        case memoryAllocationFailure = -19738, revisionNotSupported = -19739, processingError = -19740, invalidParameterError = -19741
        case invalidFrameTiming = -19742, assetDownloadFailed = -19743

        /// Lets `catch VTFrameProcessorError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? VTFrameProcessorError)?.code == code }
    }
    public static var errorDomain: String { "VTFrameProcessorErrorDomain" }
    public let code: Code
    public init(_ code: Code) { self.code = code }
    public var errorCode: Int { code.rawValue }

    public static var unknownError: Code { .unknownError }
    public static var unsupportedResolution: Code { .unsupportedResolution }
    public static var sessionNotStarted: Code { .sessionNotStarted }
    public static var sessionAlreadyActive: Code { .sessionAlreadyActive }
    public static var initializationFailed: Code { .initializationFailed }
    public static var unsupportedInput: Code { .unsupportedInput }
    public static var revisionNotSupported: Code { .revisionNotSupported }
    public static var processingError: Code { .processingError }
    public static var invalidParameterError: Code { .invalidParameterError }
    public static var assetDownloadFailed: Code { .assetDownloadFailed }
}
