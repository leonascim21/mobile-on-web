// The part of Apple's Vision that runs Core ML models, which the browser's Vision hasn't got.
// It is only there for apps that use it. A request can be made, and performing it is an error, as for all others.
@_exported import CoreML
import CoreMedia
@_exported import Vision

public enum VNImageCropAndScaleOption: UInt, Sendable { case centerCrop = 0, scaleFit, scaleFill, scaleFitRotate90CCW = 0x101, scaleFillRotate90CCW }

public final class VNCoreMLModel: @unchecked Sendable {
    public var inputImageFeatureName: String
    public var featureProvider: (any MLFeatureProvider)?
    public init(for model: MLModel) throws {
        inputImageFeatureName = model.modelDescription.inputDescriptionsByName.values.filter { $0.type == .image }.map(\.name).min() ?? ""
    }
}

open class VNCoreMLRequest: VNImageBasedRequest {
    public let model: VNCoreMLModel
    public var imageCropAndScaleOption = VNImageCropAndScaleOption.centerCrop
    public init(model: VNCoreMLModel) {
        self.model = model
        super.init(completionHandler: nil)
    }
    public init(model: VNCoreMLModel, completionHandler: VNRequestCompletionHandler?) {
        self.model = model
        super.init(completionHandler: completionHandler)
    }
}

// Only a model makes these, so there are none here.
open class VNCoreMLFeatureValueObservation: VNObservation {
    public let featureName: String
    public let featureValue: MLFeatureValue
    init(_ never: Never) { fatalError() }
}
